/**
 * BROKER MARKET — Hybrid Storage Engine
 * - Mode 1 (Static/Local): Instant localStorage + Discord Webhook / WhatsApp Checkout
 * - Mode 2 (Cloud/Supabase): Auto-loads @supabase/supabase-js when URL & Anon Key exist
 */
import { DEFAULT_CONFIG } from './config.js?v=20261230-2';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_FINANCE,
  DEFAULT_LOGS,
} from './data.js?v=20261230-2';

const STORAGE_KEY = 'broker_market_hybrid_state_v1';

export class HybridStore {
  constructor() {
    this.state = this.loadLocal();
    this.supabase = null;
    this.isCloudConnected = false;
    this.cloudError = null;
    this.realtimeChannel = null;
    this.pollTimer = null;
    this.onChangeCallback = null;
    this._syncDebounce = null;
    this._lastSnapshot = '';
  }

  onRealtimeChange(cb) {
    this.onChangeCallback = cb;
  }

  startRealtime() {
    if (!this.supabase || !this.isCloudConnected) return;

    // 1. Supabase Realtime WebSocket (instan < 1 detik jika publication aktif)
    if (this.realtimeChannel) {
      try {
        this.supabase.removeChannel(this.realtimeChannel);
      } catch (_) {}
    }

    const schedulePull = () => {
      clearTimeout(this._syncDebounce);
      this._syncDebounce = setTimeout(async () => {
        try {
          const changed = await this.syncIfChanged();
          if (changed && this.onChangeCallback) this.onChangeCallback();
        } catch (_) {}
      }, 250);
    };

    try {
      this.realtimeChannel = this.supabase
        .channel('broker-market-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, schedulePull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, schedulePull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, schedulePull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'finance_logs' }, schedulePull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_logs' }, schedulePull)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_users' }, schedulePull)
        .subscribe();
    } catch (err) {
      console.warn('Realtime WebSocket fallback ke auto-sync:', err);
    }

    // 2. Fallback auto-sync tiap 4 detik (tetap live walau Realtime publication belum diaktifkan)
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(async () => {
      if (document.visibilityState !== 'visible' || !this.isCloudConnected) return;
      try {
        const changed = await this.syncIfChanged();
        if (changed && this.onChangeCallback) this.onChangeCallback();
      } catch (_) {}
    }, 4000);
  }

  computeSnapshot() {
    return JSON.stringify({
      c: this.state.categories,
      p: this.state.products,
      o: this.state.orders,
      f: this.state.finance,
      l: this.state.logs.slice(0, 20),
      a: this.state.config.adminDiscordIds,
      fs: [this.state.config.flashSaleActive, this.state.config.flashSaleEndTime, this.state.config.flashSaleNote],
    });
  }

  async syncIfChanged() {
    await this.pullFromSupabase();
    const snap = this.computeSnapshot();
    if (snap !== this._lastSnapshot) {
      this._lastSnapshot = snap;
      this.saveLocal();
      return true;
    }
    return false;
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const mergedConfig = { ...DEFAULT_CONFIG, ...(parsed.config || {}) };
        if (!mergedConfig.discordClientId && DEFAULT_CONFIG.discordClientId) {
          mergedConfig.discordClientId = DEFAULT_CONFIG.discordClientId;
        }
        if (!mergedConfig.logoUrl && DEFAULT_CONFIG.logoUrl) {
          mergedConfig.logoUrl = DEFAULT_CONFIG.logoUrl;
        }
        if (!mergedConfig.heroVideoUrl && DEFAULT_CONFIG.heroVideoUrl) {
          mergedConfig.heroVideoUrl = DEFAULT_CONFIG.heroVideoUrl;
        }
        if (!mergedConfig.supabaseUrl && DEFAULT_CONFIG.supabaseUrl) {
          mergedConfig.supabaseUrl = DEFAULT_CONFIG.supabaseUrl;
        }
        if (!mergedConfig.supabaseAnonKey && DEFAULT_CONFIG.supabaseAnonKey) {
          mergedConfig.supabaseAnonKey = DEFAULT_CONFIG.supabaseAnonKey;
        }
        mergedConfig.ownerDiscordIds = Array.from(
          new Set([...(DEFAULT_CONFIG.ownerDiscordIds || []), ...(mergedConfig.ownerDiscordIds || [])])
        );
        mergedConfig.adminDiscordIds = Array.from(
          new Set([...(DEFAULT_CONFIG.adminDiscordIds || []), ...(mergedConfig.adminDiscordIds || [])])
        );
        const loadedUser = parsed.user || {
          name: 'Guest',
          discordId: '',
          isOwner: false,
          isAdmin: false,
          loggedIn: false,
          provider: 'discord',
        };
        // Re-evaluate roles from owner/admin lists for Discord sessions; clear old local/PIN sessions
        if (loadedUser.loggedIn && loadedUser.provider !== 'discord') {
          loadedUser.loggedIn = false;
          loadedUser.isOwner = false;
          loadedUser.isAdmin = false;
          loadedUser.name = 'Guest';
          loadedUser.discordId = '';
        } else if (loadedUser.loggedIn) {
          const idLow = String(loadedUser.discordId || '').toLowerCase();
          const unameLow = String(loadedUser.username || loadedUser.name || '').toLowerCase();
          const owners = (mergedConfig.ownerDiscordIds || []).map((x) => String(x).toLowerCase());
          const admins = (mergedConfig.adminDiscordIds || []).map((x) => String(x).toLowerCase());
          loadedUser.isOwner = owners.includes(idLow) || owners.includes(unameLow);
          loadedUser.isAdmin = loadedUser.isOwner || admins.includes(idLow) || admins.includes(unameLow);
        }
        return {
          config: mergedConfig,
          categories: parsed.categories?.length ? parsed.categories : structuredClone(DEFAULT_CATEGORIES),
          products: parsed.products?.length ? parsed.products : structuredClone(DEFAULT_PRODUCTS),
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          finance: Array.isArray(parsed.finance) ? parsed.finance : structuredClone(DEFAULT_FINANCE),
          logs: Array.isArray(parsed.logs) ? parsed.logs : structuredClone(DEFAULT_LOGS),
          wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
          cart: Array.isArray(parsed.cart) ? parsed.cart : [],
          user: loadedUser,
          theme: parsed.theme || 'dark',
        };
      }
    } catch (err) {
      console.warn('Gagal membaca localStorage, menggunakan data default:', err);
    }

    return {
      config: { ...DEFAULT_CONFIG },
      categories: structuredClone(DEFAULT_CATEGORIES),
      products: structuredClone(DEFAULT_PRODUCTS),
      orders: [],
      finance: structuredClone(DEFAULT_FINANCE),
      logs: structuredClone(DEFAULT_LOGS),
      wishlist: [],
      cart: [],
      user: {
        name: 'Guest',
        discordId: '',
        isOwner: false,
        isAdmin: false,
        loggedIn: false,
        provider: 'discord',
      },
      theme: 'dark',
    };
  }

  saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('Gagal menyimpan ke localStorage:', err);
    }
  }

  async initCloud() {
    const { supabaseUrl, supabaseAnonKey } = this.state.config;
    if (!supabaseUrl || !supabaseAnonKey) {
      this.supabase = null;
      this.isCloudConnected = false;
      this.cloudError = null;
      return false;
    }

    try {
      const { createClient } = await import(
        'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
      );
      this.supabase = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());

      // Check Discord OAuth / Supabase Auth session
      const { data: sessionData } = await this.supabase.auth.getSession();
      if (sessionData?.session?.user) {
        const sbUser = sessionData.session.user;
        const meta = sbUser.user_metadata || {};
        const discordName = meta.full_name || meta.name || meta.user_name || sbUser.email || 'Discord User';
        const discordId = meta.provider_id || meta.sub || sbUser.id;
        const ownerList = (this.state.config.ownerDiscordIds || []).map((id) => String(id).toLowerCase());
        const adminList = (this.state.config.adminDiscordIds || []).map((id) => String(id).toLowerCase());
        const isOwner = ownerList.includes(String(discordId).toLowerCase()) || ownerList.includes(String(discordName).toLowerCase());
        const isAdmin = isOwner || adminList.includes(String(discordId).toLowerCase()) || adminList.includes(String(discordName).toLowerCase());
        this.state.user = {
          name: discordName,
          username: meta.user_name || discordName,
          discordId: String(discordId),
          avatar: meta.avatar_url || '',
          isOwner,
          isAdmin,
          loggedIn: true,
          provider: 'discord',
        };
      }

      // Try pulling cloud data (fails gracefully if tables not created yet)
      await this.pullFromSupabase();
      this.isCloudConnected = true;
      this.cloudError = null;
      this._lastSnapshot = this.computeSnapshot();
      this.saveLocal();
      this.startRealtime();
      return true;
    } catch (err) {
      this.isCloudConnected = false;
      this.cloudError = err.message || 'Gagal terhubung ke Supabase';
      console.warn('Supabase init error:', err);
      return false;
    }
  }

  async pullFromSupabase() {
    if (!this.supabase) return;

    const [catRes, prodRes, ordRes, finRes, logRes, admRes] = await Promise.all([
      this.supabase.from('categories').select('*').order('created_at', { ascending: true }),
      this.supabase.from('products').select('*').order('created_at', { ascending: false }),
      this.supabase.from('orders').select('*').order('created_at', { ascending: false }),
      this.supabase.from('finance_logs').select('*').order('created_at', { ascending: false }),
      this.supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(80),
      this.supabase.from('admin_users').select('*'),
    ]);

    if (catRes.error) throw catRes.error;

    // Jika database Supabase baru dibuat (kosong), seed katalog awal otomatis sekali
    if ((!catRes.data || catRes.data.length === 0) && (!prodRes.data || prodRes.data.length === 0)) {
      for (const c of DEFAULT_CATEGORIES) {
        await this.supabase.from('categories').upsert({
          id: c.id,
          name: c.name,
          icon: c.icon,
          description: c.description,
          admin_only: c.adminOnly,
        });
      }
      for (const p of DEFAULT_PRODUCTS) {
        await this.supabase.from('products').upsert({
          id: p.id,
          name: p.name,
          category_id: p.categoryId,
          price: p.price,
          original_price: p.originalPrice,
          stock: p.stock,
          flash_sale: p.flashSale,
          official: p.official,
          description: p.description,
          image: p.image,
        });
      }
      this.state.categories = structuredClone(DEFAULT_CATEGORIES);
      this.state.products = structuredClone(DEFAULT_PRODUCTS);
    } else {
      this.state.categories = (catRes.data || []).map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon || '📦',
        description: c.description || '',
        adminOnly: Boolean(c.admin_only),
      }));

      this.state.products = (prodRes.data || []).map((p) => ({
        id: p.id,
        name: p.name,
        categoryId: p.category_id,
        price: Number(p.price),
        originalPrice: p.original_price ? Number(p.original_price) : null,
        stock: Number(p.stock),
        flashSale: Boolean(p.flash_sale),
        official: p.official !== false,
        description: p.description || '',
        image: p.image || '',
      }));
    }

    if (!admRes.error && Array.isArray(admRes.data)) {
      const cloudAdmins = admRes.data.map((a) => String(a.discord_id));
      this.state.config.adminDiscordIds = Array.from(
        new Set([...(DEFAULT_CONFIG.adminDiscordIds || []), ...cloudAdmins])
      );
      if (this.state.user?.loggedIn) {
        const idLow = String(this.state.user.discordId || '').toLowerCase();
        const unameLow = String(this.state.user.username || this.state.user.name || '').toLowerCase();
        const owners = (this.state.config.ownerDiscordIds || []).map((x) => String(x).toLowerCase());
        const admins = this.state.config.adminDiscordIds.map((x) => String(x).toLowerCase());
        this.state.user.isOwner = owners.includes(idLow) || owners.includes(unameLow);
        this.state.user.isAdmin = this.state.user.isOwner || admins.includes(idLow) || admins.includes(unameLow);
      }
    }

    if (ordRes.data) {
      this.state.orders = ordRes.data.map((o) => ({
        id: o.id,
        buyerName: o.buyer_name,
        discordId: o.discord_id || '',
        note: o.note || '',
        items: o.items || [],
        total: Number(o.total),
        status: o.status || 'pending',
        createdAt: o.created_at,
      }));
    }

    if (finRes.data) {
      this.state.finance = finRes.data.map((f) => ({
        id: f.id,
        type: f.type,
        amount: Number(f.amount),
        note: f.note || '',
        createdAt: f.created_at,
      }));
    }

    if (logRes.data) {
      const visibleLogs = [];
      for (const l of logRes.data) {
        if (l.id === '__flash_sale_config__') {
          try {
            const fs = JSON.parse(l.action);
            if (typeof fs.active === 'boolean') this.state.config.flashSaleActive = fs.active;
            if (typeof fs.endTime === 'string') this.state.config.flashSaleEndTime = fs.endTime;
            if (typeof fs.note === 'string') this.state.config.flashSaleNote = fs.note;
          } catch (_) {}
          continue;
        }
        visibleLogs.push({
          id: l.id,
          actor: l.actor,
          action: l.action,
          createdAt: l.created_at,
        });
      }
      this.state.logs = visibleLogs;
    }
  }

  async pushProduct(product) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('products').upsert({
      id: product.id,
      name: product.name,
      category_id: product.categoryId,
      price: product.price,
      original_price: product.originalPrice,
      stock: product.stock,
      flash_sale: product.flashSale,
      official: product.official,
      description: product.description,
      image: product.image,
    });
  }

  async deleteProductCloud(productId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('products').delete().eq('id', productId);
  }

  async pushCategory(cat) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('categories').upsert({
      id: cat.id,
      name: cat.name,
      icon: cat.icon,
      description: cat.description,
      admin_only: cat.adminOnly,
    });
  }

  async deleteCategoryCloud(catId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('categories').delete().eq('id', catId);
  }

  async syncCategoryOrder() {
    if (!this.isCloudConnected || !this.supabase) return;
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    const rows = this.state.categories.map((cat, idx) => ({
      id: cat.id,
      name: cat.name,
      icon: cat.icon,
      description: cat.description,
      admin_only: cat.adminOnly,
      created_at: new Date(baseMs + idx * 1000).toISOString(),
    }));
    if (rows.length) {
      await this.supabase.from('categories').upsert(rows);
    }
  }

  async pushOrder(order) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('orders').upsert({
      id: order.id,
      buyer_name: order.buyerName,
      discord_id: order.discordId || '',
      note: order.note || '',
      items: order.items,
      total: order.total,
      status: order.status,
      created_at: order.createdAt,
    });
  }

  async deleteOrderCloud(orderId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('orders').delete().eq('id', orderId);
  }

  async pushFinance(entry) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('finance_logs').upsert({
      id: entry.id,
      type: entry.type,
      amount: entry.amount,
      note: entry.note,
      created_at: entry.createdAt,
    });
  }

  async deleteFinanceCloud(financeId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('finance_logs').delete().eq('id', financeId);
  }

  async pushFlashSaleConfig() {
    if (!this.isCloudConnected || !this.supabase) return;
    const payload = JSON.stringify({
      active: Boolean(this.state.config.flashSaleActive),
      endTime: this.state.config.flashSaleEndTime || '',
      note: this.state.config.flashSaleNote || 'Harga spesial promo terbatas',
    });
    await this.supabase.from('activity_logs').upsert({
      id: '__flash_sale_config__',
      actor: '__system__',
      action: payload,
      created_at: new Date().toISOString(),
    });
  }

  async pushAdminUser(discordId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('admin_users').upsert({ discord_id: String(discordId) });
  }

  async deleteAdminUserCloud(discordId) {
    if (!this.isCloudConnected || !this.supabase) return;
    await this.supabase.from('admin_users').delete().eq('discord_id', String(discordId));
  }

  async addLog(actor, action) {
    const entry = {
      id: 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      actor,
      action,
      createdAt: new Date().toISOString(),
    };
    this.state.logs.unshift(entry);
    if (this.state.logs.length > 100) this.state.logs.pop();
    this.saveLocal();

    if (this.isCloudConnected && this.supabase) {
      try {
        await this.supabase.from('activity_logs').insert({
          id: entry.id,
          actor: entry.actor,
          action: entry.action,
          created_at: entry.createdAt,
        });
      } catch (_) {}
    }
  }

  // ===== Discord OAuth2 langsung (Implicit Grant) — cocok untuk GitHub Pages =====
  getRedirectUri() {
    return window.location.origin + window.location.pathname;
  }

  startDiscordLogin() {
    const clientId = (this.state.config.discordClientId || '').trim();
    if (!clientId) {
      throw new Error('Discord Client ID belum diisi (config.js / Admin Panel → Pengaturan & Hybrid).');
    }
    const stateToken = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem('broker_discord_oauth_state', stateToken);
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'token',
      redirect_uri: this.getRedirectUri(),
      scope: 'identify',
      state: stateToken,
      prompt: 'none',
    });
    window.location.href = `https://discord.com/oauth2/authorize?${params.toString()}`;
  }

  async handleDiscordRedirect() {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash.includes('access_token=') && !hash.includes('error=')) return null;

    const params = new URLSearchParams(hash);
    history.replaceState(null, '', window.location.pathname + '#market');

    if (params.get('error')) {
      throw new Error('Login Discord dibatalkan: ' + (params.get('error_description') || params.get('error')));
    }

    const expected = sessionStorage.getItem('broker_discord_oauth_state');
    sessionStorage.removeItem('broker_discord_oauth_state');
    if (!expected || expected !== params.get('state')) {
      throw new Error('Validasi login Discord gagal (state tidak cocok). Silakan coba lagi.');
    }

    const token = params.get('access_token');
    const res = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Gagal mengambil profil Discord (HTTP ${res.status})`);
    const me = await res.json();

    const displayName = me.global_name || me.username;
    const avatar = me.avatar
      ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=64`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(me.id) >> 22n) % 6}.png`;
    const ownerList = (this.state.config.ownerDiscordIds || []).map((x) => String(x).toLowerCase());
    const adminList = (this.state.config.adminDiscordIds || []).map((x) => String(x).toLowerCase());
    const isOwner = ownerList.includes(String(me.id)) || ownerList.includes(String(me.username).toLowerCase());
    const isAdmin = isOwner || adminList.includes(String(me.id)) || adminList.includes(String(me.username).toLowerCase());

    this.state.user = {
      name: displayName,
      username: me.username,
      discordId: String(me.id),
      avatar,
      isOwner,
      isAdmin,
      loggedIn: true,
      provider: 'discord',
    };
    this.saveLocal();

    // Revoke tidak tersedia tanpa secret; token tidak disimpan sama sekali.
    return this.state.user;
  }

  async signInWithDiscord() {
    if (!this.supabase) {
      throw new Error('Isi Supabase URL & Anon Key di Admin Panel → Pengaturan & Hybrid terlebih dahulu.');
    }
    const { error } = await this.supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (error) throw error;
  }

  async signOut() {
    if (this.supabase) {
      try {
        await this.supabase.auth.signOut();
      } catch (_) {}
    }
    this.state.user = {
      name: 'Guest',
      discordId: '',
      isOwner: false,
      isAdmin: false,
      loggedIn: false,
      provider: 'discord',
    };
    this.saveLocal();
  }

  async sendDiscordWebhook(order) {
    const url = (this.state.config.discordWebhookUrl || '').trim();
    if (!url) return { sent: false, reason: 'no-webhook' };

    const itemsLines = order.items
      .map((item) => `• **${item.name}** × ${item.qty} — $${(item.price * item.qty).toLocaleString('en-US')}`)
      .join('\n');

    const payload = {
      username: this.state.config.storeName || 'BROKER MARKET',
      embeds: [
        {
          title: `🛒 Order Baru #${order.id}`,
          color: 0x10b981,
          fields: [
            { name: 'Pembeli (IC / Discord)', value: order.buyerName || 'Guest', inline: true },
            { name: 'Total', value: `**$${order.total.toLocaleString('en-US')}**`, inline: true },
            { name: 'Item Pesanan', value: itemsLines || '-' },
            { name: 'Catatan', value: order.note || '_Tidak ada catatan_' },
          ],
          footer: { text: `${this.state.config.storeName} · Mode Hybrid` },
          timestamp: order.createdAt,
        },
      ],
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Discord Webhook gagal (HTTP ${res.status})`);
    }
    return { sent: true };
  }

  buildOrderText(order) {
    const lines = [
      `=== ORDER ${this.state.config.storeName} ===`,
      `ID Order : ${order.id}`,
      `Pembeli  : ${order.buyerName}`,
      `Tanggal  : ${new Date(order.createdAt).toLocaleString('id-ID')}`,
      `--------------------------------`,
      ...order.items.map(
        (it) => `- ${it.name} x${it.qty} = $${(it.price * it.qty).toLocaleString('en-US')}`
      ),
      `--------------------------------`,
      `TOTAL    : $${order.total.toLocaleString('en-US')}`,
      `Catatan  : ${order.note || '-'}`,
    ];
    return lines.join('\n');
  }

  exportBackupJson() {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        config: this.state.config,
        categories: this.state.categories,
        products: this.state.products,
        orders: this.state.orders,
        finance: this.state.finance,
      },
      null,
      2
    );
  }

  importBackupJson(rawText) {
    const parsed = JSON.parse(rawText);
    if (parsed.config) this.state.config = { ...DEFAULT_CONFIG, ...parsed.config };
    if (Array.isArray(parsed.categories)) this.state.categories = parsed.categories;
    if (Array.isArray(parsed.products)) this.state.products = parsed.products;
    if (Array.isArray(parsed.orders)) this.state.orders = parsed.orders;
    if (Array.isArray(parsed.finance)) this.state.finance = parsed.finance;
    this.saveLocal();
  }
}
