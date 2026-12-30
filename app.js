/**
 * BROKER MARKET — Main Application Controller
 * Mode Hybrid: GitHub Pages Statis + Discord Webhook/WA + Supabase Cloud
 */
import { HybridStore } from './storage.js?v=20261230-3';
import { makeProductSvg } from './data.js?v=20261230-3';

const store = new HybridStore();

let currentRoute = 'home';
let selectedCategory = 'all';
let searchQuery = '';
let sortMode = 'featured';
let currentAdminTab = 'orders';
let editingProductId = null;
let editingCategoryId = null;
let editingFinanceId = null;
let lastFlashLiveState = null;

function getFlashRemainingSeconds() {
  const endIso = store.state.config.flashSaleEndTime;
  if (endIso) {
    const diff = Math.floor((new Date(endIso).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  }
  return (store.state.config.flashSaleHoursLeft || 3) * 3600;
}

function isFlashSaleLive() {
  if (!store.state.config.flashSaleActive) return false;
  if (store.state.config.flashSaleEndTime) {
    return getFlashRemainingSeconds() > 0;
  }
  return true;
}

function toLocalDatetimeInputValue(iso) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3 * 3600 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ==================== HELPERS ====================
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtMoney(n) {
  return '$' + Number(n || 0).toLocaleString('en-US');
}

function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function showToast(msg, type = 'success') {
  const container = $('#toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

function isOwnerUser() {
  return Boolean(store.state.user?.loggedIn && store.state.user?.isOwner);
}

function isAdminUser() {
  return Boolean(store.state.user?.loggedIn && (store.state.user?.isOwner || store.state.user?.isAdmin));
}

function getAdminActorLabel() {
  const u = store.state.user;
  const name = u?.name || u?.username || 'Admin';
  const role = u?.isOwner ? '👑 Owner' : '⚡ Admin';
  return `${name} (${role})`;
}

function parseAdminNote(rawNote) {
  const str = String(rawNote || '');
  const match = str.match(/\s*\[Admin:\s*(.+?)\]\s*$/);
  if (match) {
    return { cleanNote: str.slice(0, match.index).trim(), adminName: match[1].trim() };
  }
  return { cleanNote: str, adminName: '-' };
}

function findLastActorFor(keyword) {
  if (!keyword) return '-';
  const needle = String(keyword).toLowerCase();
  const hit = store.state.logs.find(
    (l) => l.actor !== 'System' && String(l.action || '').toLowerCase().includes(needle)
  );
  return hit ? hit.actor : '-';
}

function getVisibleCategories() {
  return store.state.categories.filter((c) => !c.adminOnly || isAdminUser());
}

function getVisibleProducts() {
  const allowedCatIds = new Set(getVisibleCategories().map((c) => c.id));
  return store.state.products.filter((p) => allowedCatIds.has(p.categoryId));
}

// ==================== THEME & BRANDING ====================
function applyTheme() {
  const theme = store.state.theme || 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  $$('.theme-icon').forEach((el) => {
    el.textContent = theme === 'dark' ? '☀' : '☾';
  });
}

function applyBranding() {
  const cfg = store.state.config;
  document.title = `${cfg.storeName} — Desktop Marketplace`;
  $$('[data-store-name]').forEach((el) => (el.textContent = cfg.storeName));
  const flagText = $('#hero-flag-text');
  if (flagText) flagText.textContent = (cfg.heroFlagText || 'BROKER').slice(0, 10).toUpperCase();
  const taglineEl = $('#hero-tagline');
  if (taglineEl) taglineEl.textContent = cfg.tagline;

  if (cfg.logoUrl) {
    $$('.brand-emblem').forEach((el) => {
      el.innerHTML = `<img src="${esc(cfg.logoUrl)}" alt="Logo" style="width:100%;height:100%;object-fit:cover;border-radius:6px" />`;
    });
  }

  const videoEl = $('#hero-video');
  const imgEl = $('#hero-image');
  const emblemEl = $('#hero-default-emblem');
  const canvasEl = $('#hero-canvas');
  const stageEl = $('.hero-stage');

  if (cfg.heroVideoUrl) {
    if (videoEl.getAttribute('src') !== cfg.heroVideoUrl) {
      videoEl.setAttribute('src', cfg.heroVideoUrl);
    }
    videoEl.muted = true;
    videoEl.loop = true;
    videoEl.playsInline = true;
    videoEl.classList.remove('hidden');
    videoEl.play().catch(() => {});
    imgEl.classList.add('hidden');
    emblemEl.classList.add('hidden');
    canvasEl?.classList.add('hidden');
    stageEl?.classList.add('has-custom-media');
  } else if (cfg.heroImageUrl) {
    imgEl.src = cfg.heroImageUrl;
    imgEl.classList.remove('hidden');
    videoEl.classList.add('hidden');
    emblemEl.classList.add('hidden');
    canvasEl?.classList.add('hidden');
    stageEl?.classList.add('has-custom-media');
  } else {
    videoEl.classList.add('hidden');
    imgEl.classList.add('hidden');
    emblemEl.classList.remove('hidden');
    canvasEl?.classList.remove('hidden');
    stageEl?.classList.remove('has-custom-media');
  }

  const modeBadge = $('#storage-mode-badge');
  if (modeBadge) {
    if (store.isCloudConnected) {
      modeBadge.textContent = '● Live Realtime';
      modeBadge.classList.add('cloud');
    } else {
      modeBadge.textContent = '● Mode Statis';
      modeBadge.classList.remove('cloud');
    }
  }
}

function renderFooter() {
  const cfg = store.state.config;
  const catsHtml = getVisibleCategories()
    .map(
      (c) =>
        `<li><button data-footer-cat="${esc(c.id)}">${esc(c.name)}</button></li>`
    )
    .join('');

  const html = `
    <div class="footer-inner">
      <div class="footer-brand">
        <div class="brand-logo compact">
          <span class="brand-title">${esc(cfg.storeName)}</span>
        </div>
        <p>${esc(cfg.footerDescription)}</p>
      </div>
      <div class="footer-col">
        <h4>Kategori</h4>
        <ul>${catsHtml}</ul>
      </div>
      <div class="footer-col">
        <h4>Bantuan</h4>
        <ul>
          <li><button class="open-orders-btn">Lacak Pesanan</button></li>
          <li><button class="open-wishlist-btn">Wishlist Saya</button></li>
          <li><button class="open-cart-btn">Keranjang Belanja</button></li>
        </ul>
      </div>
      <div class="footer-col">
        <h4>Tentang Kami</h4>
        <ul>
          <li><button data-route="home">Halaman Utama</button></li>
          <li><button data-route="market">Katalog Market</button></li>
          ${isAdminUser() ? '<li><button class="open-admin-btn">Admin Panel</button></li>' : ''}
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>${esc(cfg.footerCopyright)}</span>
      <span>Hybrid Engine · GitHub Pages Ready</span>
    </div>
  `;

  $('#home-footer').innerHTML = html;
  $('#market-footer').innerHTML = html;
}

// ==================== ROUTING ====================
function setRoute(route, opts = {}) {
  currentRoute = route === 'market' ? 'market' : 'home';
  if (window.location.hash !== `#${currentRoute}`) {
    history.replaceState(null, '', `#${currentRoute}`);
  }
  $('#view-home').classList.toggle('active', currentRoute === 'home');
  $('#view-market').classList.toggle('active', currentRoute === 'market');

  if (opts.category) {
    selectedCategory = opts.category;
  }

  if (currentRoute === 'market') {
    renderMarket();
    if (opts.scrollTo === 'flash-sale') {
      setTimeout(() => {
        $('#section-flash-sale')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else if (opts.scrollTo === 'products') {
      setTimeout(() => {
        $('#section-products')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// ==================== HEADER / AUTH / COUNTS ====================
function updateHeaderUI() {
  const cartTotalQty = store.state.cart.reduce((sum, i) => sum + i.qty, 0);
  $$('[data-cart-count]').forEach((el) => (el.textContent = String(cartTotalQty)));

  const wishCount = store.state.wishlist.length;
  $$('[data-wishlist-count]').forEach((el) => {
    el.textContent = String(wishCount);
    el.classList.toggle('hidden', wishCount === 0);
  });

  const user = store.state.user;
  const label = user?.loggedIn ? `${user.name}` : 'Masuk';
  const initial = (user?.name || 'G').slice(0, 1).toUpperCase();
  $('#home-auth-label').textContent = label;
  $('#market-auth-label').textContent = label;

  // Tampilkan tombol Admin hanya untuk Owner / Admin yang diberi akses
  $$('.open-admin-btn').forEach((btn) => {
    btn.classList.toggle('hidden', !isAdminUser());
  });

  // Sembunyikan menu FLASH SALE di navbar Home jika jadwal Flash Sale sudah habis / nonaktif
  const flashNavLink = $('[data-market-jump="flash-sale"]');
  if (flashNavLink) {
    const hasFlashProducts = getVisibleProducts().some((p) => p.flashSale);
    flashNavLink.classList.toggle('hidden', !isFlashSaleLive() || !hasFlashProducts);
  }
  ['#home-user-avatar', '#market-user-avatar'].forEach((sel) => {
    const el = $(sel);
    if (user?.avatar) {
      el.innerHTML = `<img src="${esc(user.avatar)}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover" />`;
    } else {
      el.textContent = initial;
    }
  });

  // Render dynamic subnav categories on Home (Khusus Admin hanya tampil untuk Owner/Admin)
  const subnavCats = $('#home-subnav-cats');
  subnavCats.innerHTML = getVisibleCategories()
    .map((c) => {
      const cls = c.adminOnly ? 'subnav-link admin-cat-link' : 'subnav-link';
      const prefix = c.adminOnly ? '🔒 ' : '';
      return `<a href="#market" class="${cls}" data-market-cat="${esc(c.id)}">${prefix}${esc(c.name)}</a>`;
    })
    .join('');

  // Render dropdown menu in Market header
  const dropdown = $('#cat-dropdown-menu');
  dropdown.innerHTML = `
    <button class="cat-dropdown-item" data-select-cat="all"><span>Semua Produk</span><span>${getVisibleProducts().length}</span></button>
    ${getVisibleCategories()
      .map((c) => {
        const cnt = store.state.products.filter((p) => p.categoryId === c.id).length;
        return `<button class="cat-dropdown-item" data-select-cat="${esc(c.id)}"><span>${esc(c.icon)} ${esc(c.name)}</span><span>${cnt}</span></button>`;
      })
      .join('')}
  `;
}

// ==================== MARKET RENDERING ====================
function buildProductCardHtml(p) {
  const cat = store.state.categories.find((c) => c.id === p.categoryId);
  const isWished = store.state.wishlist.includes(p.id);
  const outOfStock = p.stock <= 0;
  const lowStock = p.stock > 0 && p.stock <= 5;
  const showFlashBadge = p.flashSale && isFlashSaleLive();

  return `
    <article class="product-card" data-product-id="${esc(p.id)}">
      <div class="product-media">
        <img src="${esc(p.image || makeProductSvg(p.name))}" alt="${esc(p.name)}" loading="lazy" />
        <div class="product-badge-row">
          ${p.official ? '<span class="badge-official">Official</span>' : ''}
          ${showFlashBadge ? '<span class="badge-flash">Flash Sale</span>' : ''}
        </div>
        <button class="wishlist-heart-btn ${isWished ? 'active' : ''}" data-toggle-wish="${esc(p.id)}" title="Simpan ke Wishlist">
          ${isWished ? '♥' : '♡'}
        </button>
      </div>
      <div class="product-body">
        <span class="product-cat-label">${esc(cat?.name || 'Umum')}</span>
        <h3 class="product-title">${esc(p.name)}</h3>
        <p class="product-desc">${esc(p.description || '')}</p>
        <div class="product-price-row">
          <div>
            <span class="product-price">${fmtMoney(p.price)}</span>
            ${p.originalPrice ? `<span class="product-old-price">${fmtMoney(p.originalPrice)}</span>` : ''}
          </div>
          <span class="product-stock ${lowStock || outOfStock ? 'low' : ''}">
            ${outOfStock ? 'Habis' : `Stok: ${p.stock}`}
          </span>
        </div>
        <div class="product-buy-row">
          <div class="qty-control">
            <button class="qty-btn" data-qty-delta="-1" ${outOfStock ? 'disabled' : ''}>−</button>
            <input type="number" class="qty-input" value="1" min="1" max="${Math.max(1, p.stock)}" ${outOfStock ? 'disabled' : ''} />
            <button class="qty-btn" data-qty-delta="1" ${outOfStock ? 'disabled' : ''}>+</button>
          </div>
          <button class="btn-primary flex-1" data-add-cart="${esc(p.id)}" ${outOfStock ? 'disabled' : ''}>
            ${outOfStock ? 'Stok Habis' : '+ Keranjang'}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderMarket() {
  const visibleCats = getVisibleCategories();
  const visibleProds = getVisibleProducts();

  // 1. Category Cards
  $('#category-cards-grid').innerHTML = visibleCats
    .map((c) => {
      const count = visibleProds.filter((p) => p.categoryId === c.id).length;
      return `
        <button class="category-card ${c.adminOnly ? 'admin-only' : ''}" data-select-cat="${esc(c.id)}">
          <div class="category-icon-box">${esc(c.icon || '📦')}</div>
          <div>
            <h3>${esc(c.name)} ${c.adminOnly ? '🔒' : ''}</h3>
            <p>${count} produk · ${esc(c.description || '')}</p>
          </div>
        </button>
      `;
    })
    .join('');

  // 2. Flash Sale Section
  const flashSection = $('#section-flash-sale');
  const flashItems = visibleProds.filter((p) => p.flashSale);
  if (!isFlashSaleLive() || flashItems.length === 0 || searchQuery.trim()) {
    flashSection.classList.add('hidden');
  } else {
    flashSection.classList.remove('hidden');
    const noteEl = $('.flash-note', flashSection);
    if (noteEl) noteEl.textContent = store.state.config.flashSaleNote || 'Harga spesial promo terbatas';
    $('#flash-sale-grid').innerHTML = flashItems.map(buildProductCardHtml).join('');
  }

  // 3. Filter Pills
  const pillsHtml = [
    `<button class="filter-pill ${selectedCategory === 'all' ? 'active' : ''}" data-select-cat="all">Semua</button>`,
    ...visibleCats.map((c) => {
      const active = selectedCategory === c.id ? 'active' : '';
      const adminCls = c.adminOnly ? 'admin-pill' : '';
      return `<button class="filter-pill ${adminCls} ${active}" data-select-cat="${esc(c.id)}">${c.adminOnly ? '🔒 ' : ''}${esc(c.name)}</button>`;
    }),
  ].join('');
  $('#category-filter-pills').innerHTML = pillsHtml;

  // 4. Filtered & Sorted Products
  let list = [...visibleProds];
  if (selectedCategory !== 'all') {
    list = list.filter((p) => p.categoryId === selectedCategory);
  }
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((p) => {
      const catName = store.state.categories.find((c) => c.id === p.categoryId)?.name || '';
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }

  if (sortMode === 'price-asc') list.sort((a, b) => a.price - b.price);
  else if (sortMode === 'price-desc') list.sort((a, b) => b.price - a.price);
  else if (sortMode === 'stock-desc') list.sort((a, b) => b.stock - a.stock);

  const activeCatObj = store.state.categories.find((c) => c.id === selectedCategory);
  $('#products-heading').textContent = q
    ? `Hasil Pencarian: "${searchQuery}"`
    : activeCatObj
    ? `Kategori: ${activeCatObj.name}`
    : 'Rekomendasi Pilihan';
  $('#products-count-sub').textContent = `Menampilkan ${list.length} produk`;

  if (list.length === 0) {
    $('#products-grid').innerHTML = `<div class="empty-state" style="grid-column:1/-1">Tidak ada produk yang cocok dengan filter saat ini.</div>`;
  } else {
    $('#products-grid').innerHTML = list.map(buildProductCardHtml).join('');
  }
}

// ==================== WISHLIST & CART DRAWERS ====================
function closeAllDrawers() {
  $('#drawer-backdrop').classList.add('hidden');
  $('#wishlist-drawer').classList.add('hidden');
  $('#cart-drawer').classList.add('hidden');
}

function openWishlistDrawer() {
  closeAllDrawers();
  const listEl = $('#wishlist-items-list');
  const items = store.state.wishlist
    .map((id) => store.state.products.find((p) => p.id === id))
    .filter(Boolean);

  if (!items.length) {
    listEl.innerHTML = `<div class="empty-state">Wishlist Anda masih kosong.<br/>Klik ikon hati pada produk untuk menyimpan.</div>`;
  } else {
    listEl.innerHTML = items
      .map(
        (p) => `
      <div class="drawer-item">
        <img src="${esc(p.image || makeProductSvg(p.name))}" alt="${esc(p.name)}" />
        <div class="drawer-item-info">
          <h4>${esc(p.name)}</h4>
          <p>${fmtMoney(p.price)} · Stok ${p.stock}</p>
        </div>
        <button class="btn-primary small" data-wish-to-cart="${esc(p.id)}">+ Cart</button>
        <button class="btn-danger small" data-toggle-wish="${esc(p.id)}">✕</button>
      </div>`
      )
      .join('');
  }

  $('#drawer-backdrop').classList.remove('hidden');
  $('#wishlist-drawer').classList.remove('hidden');
}

function openCartDrawer() {
  closeAllDrawers();
  renderCartDrawerBody();
  if (store.state.user?.loggedIn && !$('#checkout-buyer-name').value) {
    $('#checkout-buyer-name').value = store.state.user.name;
  }
  $('#drawer-backdrop').classList.remove('hidden');
  $('#cart-drawer').classList.remove('hidden');
}

function renderCartDrawerBody() {
  const listEl = $('#cart-items-list');
  const cart = store.state.cart;

  if (!cart.length) {
    listEl.innerHTML = `<div class="empty-state">Keranjang belanja kosong.<br/>Tambahkan produk dari katalog market.</div>`;
    $('#cart-total-display').textContent = '$0';
    $('#checkout-submit-btn').disabled = true;
    return;
  }

  let total = 0;
  listEl.innerHTML = cart
    .map((item) => {
      const prod = store.state.products.find((p) => p.id === item.productId);
      if (!prod) return '';
      const sub = prod.price * item.qty;
      total += sub;
      return `
        <div class="drawer-item">
          <img src="${esc(prod.image || makeProductSvg(prod.name))}" alt="${esc(prod.name)}" />
          <div class="drawer-item-info">
            <h4>${esc(prod.name)}</h4>
            <p>${fmtMoney(prod.price)} × ${item.qty} = ${fmtMoney(sub)}</p>
          </div>
          <div class="qty-control" style="height:30px">
            <button class="qty-btn" data-cart-dec="${esc(prod.id)}">−</button>
            <span style="padding:0 8px;font-size:0.8rem;font-weight:700">${item.qty}</span>
            <button class="qty-btn" data-cart-inc="${esc(prod.id)}">+</button>
          </div>
        </div>
      `;
    })
    .join('');

  $('#cart-total-display').textContent = fmtMoney(total);
  $('#checkout-submit-btn').disabled = false;
}

function addToCart(productId, qty = 1) {
  const prod = store.state.products.find((p) => p.id === productId);
  if (!prod || prod.stock <= 0) {
    showToast('Stok produk tidak mencukupi.', 'error');
    return;
  }
  const existing = store.state.cart.find((i) => i.productId === productId);
  const nextQty = (existing ? existing.qty : 0) + qty;
  if (nextQty > prod.stock) {
    showToast(`Maksimal stok tersedia: ${prod.stock}`, 'error');
    return;
  }
  if (existing) existing.qty = nextQty;
  else store.state.cart.push({ productId, qty });

  store.saveLocal();
  updateHeaderUI();
  showToast(`${prod.name} (×${qty}) masuk ke keranjang!`);
}

function buildPendingOrderFromCart() {
  const buyerName = $('#checkout-buyer-name').value.trim() || store.state.user?.name || 'Guest IC';
  const note = $('#checkout-note').value.trim();
  const items = [];
  let total = 0;

  for (const ci of store.state.cart) {
    const prod = store.state.products.find((p) => p.id === ci.productId);
    if (!prod) continue;
    if (ci.qty > prod.stock) {
      throw new Error(`Stok "${prod.name}" hanya tersisa ${prod.stock}`);
    }
    items.push({
      productId: prod.id,
      name: prod.name,
      price: prod.price,
      qty: ci.qty,
    });
    total += prod.price * ci.qty;
  }

  if (!items.length) throw new Error('Keranjang belanja masih kosong.');

  return {
    id: 'BRK-' + Date.now().toString().slice(-6),
    buyerName,
    discordId: store.state.user?.discordId || '',
    note,
    items,
    total,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
}

async function handleCheckout(mode = 'standard') {
  const cfg = store.state.config;
  const discordEnabled = Boolean((cfg.discordClientId || '').trim() || (cfg.supabaseUrl && cfg.supabaseAnonKey));
  if (cfg.requireLoginToCheckout && discordEnabled && !store.state.user?.loggedIn) {
    showToast('Silakan masuk dengan Discord terlebih dahulu untuk checkout.', 'error');
    closeAllDrawers();
    openAuthModal();
    return;
  }
  try {
    const order = buildPendingOrderFromCart();

    if (mode === 'copy') {
      await navigator.clipboard.writeText(store.buildOrderText(order));
      showToast('Format order disalin ke clipboard!');
      return;
    }

    if (mode === 'whatsapp') {
      const waNum = (store.state.config.whatsappNumber || '').replace(/[^0-9]/g, '');
      const text = encodeURIComponent(store.buildOrderText(order));
      const url = waNum ? `https://wa.me/${waNum}?text=${text}` : `https://wa.me/?text=${text}`;
      window.open(url, '_blank', 'noopener');
      showToast('Membuka WhatsApp dengan rincian order...');
      return;
    }

    // Standard checkout: kurangi stok, simpan order, kirim Discord Webhook / Supabase
    for (const item of order.items) {
      const prod = store.state.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.qty);
        await store.pushProduct(prod);
      }
    }

    store.state.orders.unshift(order);
    store.state.cart = [];
    store.saveLocal();
    await store.pushOrder(order);
    await store.addLog(order.buyerName, `Membuat order baru #${order.id} senilai ${fmtMoney(order.total)}`);

    let webhookMsg = '';
    if (store.state.config.discordWebhookUrl) {
      try {
        await store.sendDiscordWebhook(order);
        webhookMsg = ' & terkirim ke Discord!';
      } catch (err) {
        console.warn(err);
        webhookMsg = ' (Webhook Discord gagal, cek URL di Admin)';
      }
    }

    $('#checkout-note').value = '';
    updateHeaderUI();
    renderMarket();
    closeAllDrawers();
    showToast(`Order #${order.id} berhasil dibuat${webhookMsg}`);
    openOrdersModal();
  } catch (err) {
    showToast(err.message || 'Checkout gagal', 'error');
  }
}

// ==================== MODALS ====================
function closeAllModals() {
  $('#modal-backdrop').classList.add('hidden');
  $('#orders-modal').classList.add('hidden');
  $('#auth-modal').classList.add('hidden');
  $('#admin-modal').classList.add('hidden');
}

function openOrdersModal() {
  closeAllModals();
  renderOrdersModalBody();
  $('#modal-backdrop').classList.remove('hidden');
  $('#orders-modal').classList.remove('hidden');
}

function renderOrdersModalBody() {
  const body = $('#orders-list-body');
  const orders = store.state.orders;
  if (!orders.length) {
    body.innerHTML = `<div class="empty-state">Belum ada riwayat pesanan.</div>`;
    return;
  }

  const statusMap = {
    pending: 'Menunggu',
    processing: 'Diproses',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
  };

  body.innerHTML = orders
    .map(
      (o) => `
      <div class="admin-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <div>
            <strong>#${esc(o.id)}</strong> · <span>${esc(o.buyerName)}</span>
            <div style="font-size:0.74rem;color:var(--text-muted)">${fmtDate(o.createdAt)}</div>
          </div>
          <span class="status-pill ${esc(o.status)}">${statusMap[o.status] || esc(o.status)}</span>
        </div>
        <ul style="margin:6px 0;padding-left:18px;font-size:0.82rem;color:var(--text-secondary)">
          ${o.items.map((it) => `<li>${esc(it.name)} × ${it.qty} (${fmtMoney(it.price * it.qty)})</li>`).join('')}
        </ul>
        ${o.note ? `<p style="margin:6px 0 0;font-size:0.78rem;color:var(--text-muted)">Catatan: ${esc(o.note)}</p>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid var(--border-subtle)">
          <strong style="color:var(--accent-emerald)">Total: ${fmtMoney(o.total)}</strong>
          <button class="btn-secondary small" data-copy-order="${esc(o.id)}">Salin Struk</button>
        </div>
      </div>`
    )
    .join('');
}

function openAuthModal() {
  closeAllModals();
  const user = store.state.user;
  const hasSupabase = Boolean(store.state.config.supabaseUrl && store.state.config.supabaseAnonKey);
  const hasDiscordDirect = Boolean((store.state.config.discordClientId || '').trim());
  const discordReady = hasDiscordDirect || hasSupabase;

  const roleBadge = user?.isOwner
    ? '<span class="status-pill pending">👑 Owner</span>'
    : user?.isAdmin
    ? '<span class="status-pill pending">⚡ Admin</span>'
    : '<span class="status-pill completed">Member</span>';

  $('#auth-modal-body').innerHTML = `
    ${
      user?.loggedIn
        ? `
      <div class="admin-card" style="margin-bottom:0">
        <p style="margin:0 0 8px;font-size:0.82rem;color:var(--text-secondary)">Sedang masuk dengan Discord:</p>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          ${user.avatar ? `<img src="${esc(user.avatar)}" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover" />` : ''}
          <div>
            <h4 style="margin:0 0 4px">${esc(user.name)} ${roleBadge}</h4>
            <p style="margin:0;font-size:0.76rem;color:var(--text-muted)">Discord ID: <code>${esc(user.discordId || '-')}</code></p>
          </div>
        </div>
        <div style="margin-top:14px;display:flex;gap:8px">
          ${isAdminUser() ? '<button class="btn-primary small" id="auth-go-admin">Buka Admin Panel</button>' : ''}
          <button class="btn-danger small" id="auth-logout-btn">Keluar</button>
        </div>
      </div>`
        : `
    <div class="admin-card" style="text-align:center;margin-bottom:0">
      <h4>Masuk dengan Discord</h4>
      <p style="margin:0 0 14px;font-size:0.8rem;color:var(--text-secondary)">
        ${discordReady ? 'Login aman memakai akun Discord kamu. Akses Admin diberikan langsung oleh Owner berdasarkan Discord ID.' : 'Login Discord belum dikonfigurasi. Owner perlu mengisi Discord Client ID di config.js.'}
      </p>
      <button class="btn-primary full-width" id="discord-oauth-btn" style="background:#5865F2;color:#fff" ${discordReady ? '' : 'disabled'}>
        <svg width="18" height="18" viewBox="0 0 127 96" fill="currentColor"><path d="M107.7 8.1A105 105 0 0 0 81.5 0a72 72 0 0 0-3.4 6.8 97.7 97.7 0 0 0-29.1 0A72 72 0 0 0 45.6 0a105.9 105.9 0 0 0-26.3 8.1C2.8 32.7-1.7 56.6.5 80.2a105.7 105.7 0 0 0 32.2 16.2 77.7 77.7 0 0 0 6.9-11.2 68.4 68.4 0 0 1-10.9-5.2l2.7-2.1a75.6 75.6 0 0 0 64.3 0l2.7 2.1a68.7 68.7 0 0 1-10.9 5.2 77 77 0 0 0 6.9 11.2 105.3 105.3 0 0 0 32.2-16.2c2.6-27.3-4.5-51-18.9-72.1zM42.5 65.7c-6.3 0-11.4-5.7-11.4-12.8s5-12.8 11.4-12.8 11.5 5.8 11.4 12.8c0 7-5 12.8-11.4 12.8zm42.1 0c-6.3 0-11.4-5.7-11.4-12.8s5-12.8 11.4-12.8 11.5 5.8 11.4 12.8c0 7-5 12.8-11.4 12.8z"/></svg>
        Masuk dengan Discord
      </button>
    </div>`
    }
  `;

  $('#modal-backdrop').classList.remove('hidden');
  $('#auth-modal').classList.remove('hidden');
}

// ==================== ADMIN PANEL (7 TABS) ====================
function openAdminModal() {
  if (!isAdminUser()) {
    showToast('Masuk dengan akun Discord yang terdaftar sebagai Admin untuk mengakses Mode Tuhan.', 'error');
    openAuthModal();
    return;
  }
  closeAllModals();
  $('#admin-mode-subtitle').textContent = `Aktif sebagai: ${getAdminActorLabel()} · ${
    store.isCloudConnected
      ? 'Terhubung ke Supabase Cloud (Real-Time)'
      : 'Mode Statis Lokal'
  }`;
  renderAdminTab();
  $('#modal-backdrop').classList.remove('hidden');
  $('#admin-modal').classList.remove('hidden');
}

function renderAdminTab() {
  $$('.admin-tab').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.tab === currentAdminTab)
  );
  const body = $('#admin-tab-content');

  if (currentAdminTab === 'orders') {
    body.innerHTML = renderAdminOrdersTab();
  } else if (currentAdminTab === 'products') {
    body.innerHTML = renderAdminProductsTab();
  } else if (currentAdminTab === 'categories') {
    body.innerHTML = renderAdminCategoriesTab();
  } else if (currentAdminTab === 'finance') {
    body.innerHTML = renderAdminFinanceTab();
  } else if (currentAdminTab === 'admins') {
    body.innerHTML = renderAdminUsersTab();
  } else if (currentAdminTab === 'logs') {
    body.innerHTML = renderAdminLogsTab();
  } else if (currentAdminTab === 'settings') {
    body.innerHTML = renderAdminSettingsTab();
  }
}

function renderAdminOrdersTab() {
  const orders = store.state.orders;
  if (!orders.length) {
    return `<div class="empty-state">Belum ada orderan masuk.</div>`;
  }
  return `
    <div class="admin-card">
      <h4>Daftar Orderan Masuk (${orders.length})</h4>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>ID & Waktu</th>
              <th>Pembeli</th>
              <th>Item</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${orders
              .map(
                (o) => {
                  const handledBy = findLastActorFor(`#${o.id}`);
                  return `
              <tr>
                <td><strong>#${esc(o.id)}</strong><br/><small style="color:var(--text-muted)">${fmtDate(o.createdAt)}</small></td>
                <td>${esc(o.buyerName)}${o.note ? `<br/><small style="color:var(--text-muted)">"${esc(o.note)}"</small>` : ''}</td>
                <td>${o.items.map((i) => `${esc(i.name)} ×${i.qty}`).join('<br/>')}</td>
                <td><strong>${fmtMoney(o.total)}</strong>${handledBy !== '-' ? `<br/><small style="color:var(--text-muted)">Oleh: ${esc(handledBy)}</small>` : ''}</td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center">
                    <select class="select-input" style="min-width:125px" data-order-status="${esc(o.id)}">
                      <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Menunggu</option>
                      <option value="processing" ${o.status === 'processing' ? 'selected' : ''}>Diproses</option>
                      <option value="completed" ${o.status === 'completed' ? 'selected' : ''}>Selesai</option>
                      <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Dibatalkan</option>
                    </select>
                    <button class="btn-danger small" data-del-order="${esc(o.id)}" title="Hapus order">Hapus</button>
                  </div>
                </td>
              </tr>`;
                }
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminProductsTab() {
  const editing = editingProductId
    ? store.state.products.find((p) => p.id === editingProductId)
    : null;
  const cfg = store.state.config;
  const endInputVal = toLocalDatetimeInputValue(cfg.flashSaleEndTime);

  return `
    <div class="admin-card">
      <h4>⚡ Pengaturan Jadwal & Jam Flash Sale</h4>
      <form id="admin-flashsale-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Berakhir Pada (Tanggal & Jam)</label>
            <input type="datetime-local" id="fs-end-time" class="text-input" value="${esc(endInputVal)}" />
          </div>
          <div class="form-group">
            <label>Teks Promo Flash Sale</label>
            <input type="text" id="fs-note" class="text-input" value="${esc(cfg.flashSaleNote || 'Harga spesial promo terbatas')}" placeholder="Harga spesial promo terbatas" />
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
          <span style="font-size:0.76rem;color:var(--text-secondary)">Atur cepat dari sekarang:</span>
          <button type="button" class="btn-secondary small" data-fs-preset="1">+1 Jam</button>
          <button type="button" class="btn-secondary small" data-fs-preset="3">+3 Jam</button>
          <button type="button" class="btn-secondary small" data-fs-preset="6">+6 Jam</button>
          <button type="button" class="btn-secondary small" data-fs-preset="12">+12 Jam</button>
          <button type="button" class="btn-secondary small" data-fs-preset="24">+24 Jam</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <label style="display:flex;align-items:center;gap:6px;font-size:0.84rem;cursor:pointer">
            <input type="checkbox" id="fs-active" ${cfg.flashSaleActive ? 'checked' : ''} /> Aktifkan Section Flash Sale
          </label>
          <button type="submit" class="btn-primary">Simpan Jadwal Flash Sale</button>
        </div>
      </form>
    </div>

    <div class="admin-card">
      <h4>${editing ? `Edit Produk: ${esc(editing.name)}` : 'Tambah Produk Baru'}</h4>
      <form id="admin-product-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Nama Produk</label>
            <input type="text" id="prod-name" class="text-input" value="${esc(editing?.name || '')}" required />
          </div>
          <div class="form-group">
            <label>Kategori</label>
            <select id="prod-cat" class="select-input">
              ${store.state.categories
                .map(
                  (c) =>
                    `<option value="${esc(c.id)}" ${editing?.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Harga ($)</label>
            <input type="number" id="prod-price" class="text-input" min="0" value="${editing?.price ?? 10000}" required />
          </div>
          <div class="form-group">
            <label>Harga Coret / Asli (Opsional)</label>
            <input type="number" id="prod-orig-price" class="text-input" min="0" value="${editing?.originalPrice ?? ''}" placeholder="Kosongkan jika tidak diskon" />
          </div>
          <div class="form-group">
            <label>Stok</label>
            <input type="number" id="prod-stock" class="text-input" min="0" value="${editing?.stock ?? 10}" required />
          </div>
          <div class="form-group">
            <label>URL Gambar (atau upload file di bawah)</label>
            <input type="text" id="prod-image" class="text-input" value="${esc(editing?.image && !editing.image.startsWith('data:image/svg') ? editing.image : '')}" placeholder="https://... (kosong = auto SVG)" />
          </div>
        </div>
        <div class="form-group">
          <label>Upload Gambar Lokal (opsional, otomatis dikonversi)</label>
          <input type="file" id="prod-image-file" accept="image/*" class="text-input" />
        </div>
        <div class="form-group">
          <label>Deskripsi Singkat</label>
          <input type="text" id="prod-desc" class="text-input" value="${esc(editing?.description || '')}" placeholder="Keterangan singkat produk..." />
        </div>
        <div style="display:flex;gap:18px;align-items:center;margin-bottom:14px;flex-wrap:wrap">
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer">
            <input type="checkbox" id="prod-flash" ${editing?.flashSale ? 'checked' : ''} /> Tampilkan di Flash Sale
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer">
            <input type="checkbox" id="prod-official" ${editing ? (editing.official ? 'checked' : '') : 'checked'} /> Badge Official
          </label>
        </div>
        <div style="display:flex;gap:8px">
          <button type="submit" class="btn-primary">${editing ? 'Simpan Perubahan' : '+ Tambah Produk'}</button>
          ${editing ? '<button type="button" class="btn-secondary" id="cancel-edit-prod">Batal Edit</button>' : ''}
        </div>
      </form>
    </div>

    <div class="admin-card">
      <h4>Katalog Produk (${store.state.products.length})</h4>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Produk</th><th>Kategori</th><th>Harga</th><th>Stok</th><th>Promo</th><th>Diubah Oleh</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            ${store.state.products
              .map((p) => {
                const catName = store.state.categories.find((c) => c.id === p.categoryId)?.name || '-';
                const lastActor = findLastActorFor(p.name);
                return `
                <tr>
                  <td><strong>${esc(p.name)}</strong></td>
                  <td>${esc(catName)}</td>
                  <td>${fmtMoney(p.price)}</td>
                  <td>${p.stock}</td>
                  <td>${p.flashSale ? '<span class="badge-flash">Flash</span>' : '-'}</td>
                  <td><small style="color:var(--text-secondary)">${esc(lastActor)}</small></td>
                  <td style="display:flex;gap:6px">
                    <button class="btn-secondary small" data-edit-prod="${esc(p.id)}">Edit</button>
                    <button class="btn-danger small" data-del-prod="${esc(p.id)}">Hapus</button>
                  </td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminCategoriesTab() {
  const editing = editingCategoryId
    ? store.state.categories.find((c) => c.id === editingCategoryId)
    : null;

  return `
    <div class="admin-card">
      <h4>${editing ? `Edit Kategori: ${esc(editing.name)}` : 'Tambah Kategori Baru'}</h4>
      <form id="admin-cat-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Nama Kategori</label>
            <input type="text" id="cat-name" class="text-input" value="${esc(editing?.name || '')}" placeholder="Contoh: Kendaraan" required />
          </div>
          <div class="form-group">
            <label>Ikon Emoji</label>
            <input type="text" id="cat-icon" class="text-input" value="${esc(editing?.icon || '📦')}" />
          </div>
        </div>
        <div class="form-group">
          <label>Deskripsi</label>
          <input type="text" id="cat-desc" class="text-input" value="${esc(editing?.description || '')}" placeholder="Deskripsi singkat kategori..." />
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;margin-bottom:12px;cursor:pointer">
          <input type="checkbox" id="cat-admin-only" ${editing?.adminOnly ? 'checked' : ''} /> Khusus Admin (🔒)
        </label>
        <div style="display:flex;gap:8px">
          <button type="submit" class="btn-primary">${editing ? 'Simpan Perubahan' : '+ Tambah Kategori'}</button>
          ${editing ? '<button type="button" class="btn-secondary" id="cancel-edit-cat">Batal Edit</button>' : ''}
        </div>
      </form>
    </div>

    <div class="admin-card">
      <h4>Daftar Kategori (${store.state.categories.length}) <small style="font-weight:500;color:var(--text-muted)">— Seret baris (⋮⋮) atau klik ▲▼ untuk mengatur urutan</small></h4>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th style="width:42px">Urut</th><th>Ikon</th><th>Nama</th><th>Akses</th><th>Aksi</th></tr></thead>
          <tbody id="admin-cat-sortable-list">
            ${store.state.categories
              .map(
                (c, idx) => `
              <tr class="cat-drag-row" draggable="true" data-cat-id="${esc(c.id)}" data-cat-index="${idx}">
                <td class="drag-handle-cell" title="Seret untuk memindahkan">⋮⋮</td>
                <td>${esc(c.icon)}</td>
                <td><strong>${esc(c.name)}</strong><br/><small style="color:var(--text-muted)">${esc(c.description)}</small></td>
                <td>${c.adminOnly ? '<span class="status-pill pending">Khusus Admin</span>' : '<span class="status-pill completed">Publik</span>'}</td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center">
                    <button class="btn-secondary small" data-move-cat="${esc(c.id)}" data-move-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Geser ke atas">▲</button>
                    <button class="btn-secondary small" data-move-cat="${esc(c.id)}" data-move-dir="1" ${idx === store.state.categories.length - 1 ? 'disabled' : ''} title="Geser ke bawah">▼</button>
                    <button class="btn-secondary small" data-edit-cat="${esc(c.id)}">Edit</button>
                    <button class="btn-danger small" data-del-cat="${esc(c.id)}">Hapus</button>
                  </div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminFinanceTab() {
  const editing = editingFinanceId
    ? store.state.finance.find((f) => f.id === editingFinanceId)
    : null;

  const income = store.state.finance
    .filter((f) => f.type === 'income')
    .reduce((s, f) => s + Number(f.amount), 0);
  const expense = store.state.finance
    .filter((f) => f.type === 'expense')
    .reduce((s, f) => s + Number(f.amount), 0);
  const net = income - expense;

  return `
    <div class="stats-grid">
      <div class="stat-box income"><span>Total Pemasukan</span><strong>${fmtMoney(income)}</strong></div>
      <div class="stat-box expense"><span>Total Pengeluaran</span><strong>${fmtMoney(expense)}</strong></div>
      <div class="stat-box"><span>Saldo Kas Bersih</span><strong>${fmtMoney(net)}</strong></div>
    </div>

    <div class="admin-card">
      <h4>${editing ? 'Edit Transaksi Keuangan' : 'Catat Transaksi Keuangan'}</h4>
      <form id="admin-finance-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Jenis</label>
            <select id="fin-type" class="select-input">
              <option value="income" ${editing?.type === 'income' ? 'selected' : ''}>Pemasukan (+)</option>
              <option value="expense" ${editing?.type === 'expense' ? 'selected' : ''}>Pengeluaran (-)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Nominal ($)</label>
            <input type="number" id="fin-amount" class="text-input" min="1" value="${editing?.amount ?? ''}" required />
          </div>
        </div>
        <div class="form-group">
          <label>Keterangan</label>
          <input type="text" id="fin-note" class="text-input" value="${esc(editing ? parseAdminNote(editing.note).cleanNote : '')}" placeholder="Contoh: Restock peluru 5.56mm" required />
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button type="submit" class="btn-primary">${editing ? 'Simpan Perubahan' : 'Catat Transaksi'}</button>
          ${editing ? '<button type="button" class="btn-secondary" id="cancel-edit-fin">Batal Edit</button>' : ''}
          <small style="color:var(--text-muted)">Dicatat oleh: <strong>${esc(getAdminActorLabel())}</strong></small>
        </div>
      </form>
    </div>

    <div class="admin-card">
      <h4>Buku Kas (${store.state.finance.length})</h4>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th>Waktu</th><th>Jenis</th><th>Keterangan</th><th>Diinput Oleh</th><th>Nominal</th><th>Aksi</th></tr></thead>
          <tbody>
            ${store.state.finance
              .map((f) => {
                const parsed = parseAdminNote(f.note);
                return `
              <tr>
                <td>${fmtDate(f.createdAt)}</td>
                <td><span class="status-pill ${f.type === 'income' ? 'completed' : 'cancelled'}">${f.type === 'income' ? 'Masuk' : 'Keluar'}</span></td>
                <td>${esc(parsed.cleanNote)}</td>
                <td><small style="color:var(--text-secondary)">${esc(parsed.adminName)}</small></td>
                <td><strong>${f.type === 'income' ? '+' : '-'}${fmtMoney(f.amount)}</strong></td>
                <td style="display:flex;gap:6px">
                  <button class="btn-secondary small" data-edit-fin="${esc(f.id)}">Edit</button>
                  <button class="btn-danger small" data-del-fin="${esc(f.id)}">Hapus</button>
                </td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminUsersTab() {
  const owner = isOwnerUser();
  const owners = store.state.config.ownerDiscordIds || [];
  const admins = store.state.config.adminDiscordIds || [];

  return `
    <div class="admin-card">
      <h4>👑 Owner Market (Akses Penuh)</h4>
      <p style="margin:0 0 12px;font-size:0.78rem;color:var(--text-secondary)">
        Hanya Owner yang dapat memberi atau mencabut akses Admin kepada pengguna Discord lain.
      </p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${owners
          .map((id) => `<span class="status-pill pending" style="padding:6px 12px">👑 ${esc(id)}</span>`)
          .join('')}
      </div>
    </div>

    <div class="admin-card" style="margin-bottom:0">
      <h4>⚡ Daftar Admin (Diberi Akses oleh Owner)</h4>
      ${
        owner
          ? `
      <form id="admin-discord-add-form" style="display:flex;gap:10px;margin-bottom:14px">
        <input type="text" id="new-admin-discord" class="text-input" placeholder="Masukkan Discord User ID atau username Discord..." required />
        <button type="submit" class="btn-primary">+ Beri Akses Admin</button>
      </form>`
          : `<p style="margin:0 0 12px;font-size:0.78rem;color:var(--accent-amber)">🔒 Hanya Owner yang dapat menambah atau menghapus Admin.</p>`
      }
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${
          admins.length
            ? admins
                .map(
                  (id) => `
          <span class="status-pill completed" style="gap:8px;padding:6px 12px">
            ⚡ ${esc(id)}
            ${owner ? `<button data-del-admin-id="${esc(id)}" style="border:none;background:none;cursor:pointer;color:inherit;font-weight:800" title="Cabut akses Admin">✕</button>` : ''}
          </span>`
                )
                .join('')
            : '<span style="font-size:0.8rem;color:var(--text-muted)">Belum ada Admin tambahan.</span>'
        }
      </div>
      ${
        owner && !store.isCloudConnected
          ? `<p style="margin:14px 0 0;font-size:0.74rem;color:var(--text-muted)">Catatan Mode Statis: perubahan di sini tersimpan di browser ini. Agar Admin baru langsung aktif di perangkat mereka, tambahkan ID mereka ke <code>adminDiscordIds</code> di <code>config.js</code> (atau hubungkan Supabase).</p>`
          : ''
      }
    </div>
  `;
}

function renderAdminLogsTab() {
  return `
    <div class="admin-card">
      <h4>Log Aktivitas Admin & Order (${store.state.logs.length})</h4>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th>Waktu</th><th>Nama Admin / Pelaku</th><th>Aktivitas</th></tr></thead>
          <tbody>
            ${store.state.logs
              .map(
                (l) => `
              <tr>
                <td>${fmtDate(l.createdAt)}</td>
                <td><span class="status-pill ${String(l.actor).includes('Owner') || String(l.actor).includes('Admin') ? 'pending' : 'completed'}">${esc(l.actor)}</span></td>
                <td>${esc(l.action)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminSettingsTab() {
  const cfg = store.state.config;
  return `
    <form id="admin-settings-form">
      <div class="admin-card">
        <h4>Identitas Toko & Tampilan</h4>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Nama Toko</label>
            <input type="text" id="set-store-name" class="text-input" value="${esc(cfg.storeName)}" />
          </div>
          <div class="form-group">
            <label>Teks Bendera Hero (Max 10 huruf)</label>
            <input type="text" id="set-flag-text" class="text-input" value="${esc(cfg.heroFlagText)}" maxlength="10" />
          </div>
          <div class="form-group">
            <label>Tagline Hero</label>
            <input type="text" id="set-tagline" class="text-input" value="${esc(cfg.tagline)}" />
          </div>
          <div class="form-group">
            <label>Teks Footer Copyright</label>
            <input type="text" id="set-copyright" class="text-input" value="${esc(cfg.footerCopyright)}" />
          </div>
          <div class="form-group">
            <label>URL Video Hero (.mp4, opsional)</label>
            <input type="text" id="set-hero-video" class="text-input" value="${esc(cfg.heroVideoUrl)}" placeholder="Kosongkan untuk bendera animasi default" />
          </div>
          <div class="form-group">
            <label>URL Gambar Banner Hero (opsional)</label>
            <input type="text" id="set-hero-img" class="text-input" value="${esc(cfg.heroImageUrl)}" placeholder="https://..." />
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer">
          <input type="checkbox" id="set-flash-active" ${cfg.flashSaleActive ? 'checked' : ''} /> Aktifkan Section Flash Sale
        </label>
      </div>

      <div class="admin-card">
        <h4>Login Discord (Tanpa Server)</h4>
        <div class="form-group">
          <label>Discord Application Client ID</label>
          <input type="text" id="set-discord-client" class="text-input" value="${esc(cfg.discordClientId)}" placeholder="Contoh: 1234567890123456789" />
          <small style="color:var(--text-muted);font-size:0.74rem">Redirect URI yang wajib didaftarkan di Discord Developer Portal → OAuth2: <code>${esc(store.getRedirectUri())}</code></small>
        </div>
      </div>

      <div class="admin-card">
        <h4>Opsi 1 — Integrasi Checkout Statis (Discord Webhook & WhatsApp)</h4>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Discord Webhook URL</label>
            <input type="text" id="set-webhook" class="text-input" value="${esc(cfg.discordWebhookUrl)}" placeholder="https://discord.com/api/webhooks/..." />
          </div>
          <div class="form-group">
            <label>Nomor WhatsApp (tanpa +, contoh: 628123...)</label>
            <input type="text" id="set-wa" class="text-input" value="${esc(cfg.whatsappNumber)}" placeholder="6281234567890" />
          </div>
        </div>
      </div>

      <div class="admin-card">
        <h4>Opsi 2 — Integrasi Supabase Cloud (Database & Login Discord OAuth)</h4>
        <p style="margin:0 0 12px;font-size:0.78rem;color:var(--text-secondary)">
          Status saat ini: <strong>${store.isCloudConnected ? '🟢 Terhubung ke Supabase' : '🟡 Mode Statis Lokal'}</strong>
          ${store.cloudError ? `<br/><span style="color:var(--accent-danger)">Error: ${esc(store.cloudError)}</span>` : ''}
        </p>
        <div class="form-grid-2">
          <div class="form-group">
            <label>Supabase Project URL</label>
            <input type="text" id="set-sb-url" class="text-input" value="${esc(cfg.supabaseUrl)}" placeholder="https://xxxx.supabase.co" />
          </div>
          <div class="form-group">
            <label>Supabase Anon Public Key</label>
            <input type="password" id="set-sb-key" class="text-input" value="${esc(cfg.supabaseAnonKey)}" placeholder="eyJhbGciOi..." />
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button type="submit" class="btn-primary">Simpan Semua Pengaturan</button>
          <button type="button" class="btn-secondary" id="sync-to-supabase-btn">Push Data Lokal ke Supabase</button>
        </div>
      </div>
    </form>

    <div class="admin-card" style="margin-bottom:0">
      <h4>Backup & Restore Data (JSON)</h4>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button class="btn-secondary" id="export-json-btn">⬇ Download Backup JSON</button>
        <label class="btn-secondary" style="cursor:pointer">
          ⬆ Restore dari JSON
          <input type="file" id="import-json-input" accept="application/json" class="hidden" />
        </label>
      </div>
    </div>
  `;
}

// ==================== HERO CANVAS PARTICLES ====================
function initHeroCanvas() {
  const canvas = $('#hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  const embers = Array.from({ length: 42 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1 + Math.random() * 2.2,
    vy: 0.0004 + Math.random() * 0.0009,
    vx: (Math.random() - 0.5) * 0.0004,
    alpha: 0.2 + Math.random() * 0.55,
  }));

  function resize() {
    w = canvas.width = canvas.offsetWidth || window.innerWidth;
    h = canvas.height = canvas.offsetHeight || window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function frame() {
    if (currentRoute === 'home') {
      ctx.clearRect(0, 0, w, h);
      for (const e of embers) {
        e.y -= e.vy;
        e.x += e.vx;
        if (e.y < -0.05) {
          e.y = 1.05;
          e.x = Math.random();
        }
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 158, 11, ${e.alpha})`;
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ==================== FLASH SALE TIMER ====================
function updateFlashCountdownDisplay() {
  const liveNow = isFlashSaleLive();
  if (lastFlashLiveState !== null && lastFlashLiveState !== liveNow) {
    lastFlashLiveState = liveNow;
    updateHeaderUI();
    if (currentRoute === 'market') renderMarket();
    if (!liveNow) showToast('Waktu Flash Sale telah berakhir.');
  } else {
    lastFlashLiveState = liveNow;
  }

  const el = $('#flash-countdown');
  if (!el) return;
  if (!liveNow) {
    el.textContent = '00 : 00 : 00';
    $('#section-flash-sale')?.classList.add('hidden');
    return;
  }
  const rem = getFlashRemainingSeconds();
  const days = Math.floor(rem / 86400);
  const hrs = String(Math.floor((rem % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
  const secs = String(rem % 60).padStart(2, '0');
  el.textContent = days > 0 ? `${days}h ${hrs} : ${mins} : ${secs}` : `${hrs} : ${mins} : ${secs}`;
}

function startFlashCountdown() {
  updateFlashCountdownDisplay();
  setInterval(updateFlashCountdownDisplay, 1000);
}

// ==================== GLOBAL EVENT DELEGATION ====================
function bindEvents() {
  // Click delegation
  document.addEventListener('click', async (e) => {
    const target = e.target;

    // Route links
    const routeEl = target.closest('[data-route]');
    if (routeEl) {
      e.preventDefault();
      setRoute(routeEl.dataset.route);
      return;
    }

    // Home subnav jump
    const jumpEl = target.closest('[data-market-jump]');
    if (jumpEl) {
      e.preventDefault();
      setRoute('market', { category: 'all', scrollTo: jumpEl.dataset.marketJump });
      return;
    }

    const marketCatEl = target.closest('[data-market-cat]');
    if (marketCatEl) {
      e.preventDefault();
      const catId = marketCatEl.dataset.marketCat;
      const catObj = store.state.categories.find((c) => c.id === catId);
      if (catObj?.adminOnly && !isAdminUser()) {
        showToast('Kategori ini khusus Admin. Masuk dengan PIN Admin terlebih dahulu.', 'error');
        openAuthModal();
        return;
      }
      setRoute('market', { category: catId, scrollTo: 'products' });
      return;
    }

    // Footer cat link
    const footerCat = target.closest('[data-footer-cat]');
    if (footerCat) {
      setRoute('market', { category: footerCat.dataset.footerCat, scrollTo: 'products' });
      return;
    }

    // Hero CTA
    if (target.closest('#hero-shop-btn')) {
      setRoute('market', { category: 'all' });
      return;
    }

    // Theme toggle
    if (target.closest('.theme-toggle-btn')) {
      store.state.theme = store.state.theme === 'dark' ? 'light' : 'dark';
      store.saveLocal();
      applyTheme();
      return;
    }

    // Category dropdown toggle
    if (target.closest('#cat-dropdown-btn')) {
      $('#cat-dropdown-menu').classList.toggle('hidden');
      return;
    } else if (!target.closest('.cat-dropdown-wrap')) {
      $('#cat-dropdown-menu')?.classList.add('hidden');
    }

    // Select category inside Market
    const selCat = target.closest('[data-select-cat]');
    if (selCat) {
      selectedCategory = selCat.dataset.selectCat;
      $('#cat-dropdown-menu')?.classList.add('hidden');
      renderMarket();
      return;
    }

    if (target.closest('#view-all-cats-btn')) {
      selectedCategory = 'all';
      renderMarket();
      $('#section-products')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // Qty +/- inside Product Card
    const qtyBtn = target.closest('[data-qty-delta]');
    if (qtyBtn) {
      const wrap = qtyBtn.closest('.qty-control');
      const input = wrap.querySelector('.qty-input');
      const max = Number(input.max) || 99;
      const next = Math.min(max, Math.max(1, (Number(input.value) || 1) + Number(qtyBtn.dataset.qtyDelta)));
      input.value = String(next);
      return;
    }

    // Add to cart
    const addBtn = target.closest('[data-add-cart]');
    if (addBtn) {
      const card = addBtn.closest('.product-card');
      const qty = Number(card?.querySelector('.qty-input')?.value) || 1;
      addToCart(addBtn.dataset.addCart, qty);
      return;
    }

    // Wishlist toggle
    const wishBtn = target.closest('[data-toggle-wish]');
    if (wishBtn) {
      const id = wishBtn.dataset.toggleWish;
      const idx = store.state.wishlist.indexOf(id);
      if (idx >= 0) {
        store.state.wishlist.splice(idx, 1);
        showToast('Dihapus dari Wishlist');
      } else {
        store.state.wishlist.push(id);
        showToast('Disimpan ke Wishlist ❤');
      }
      store.saveLocal();
      updateHeaderUI();
      if (currentRoute === 'market') renderMarket();
      if (!$('#wishlist-drawer').classList.contains('hidden')) openWishlistDrawer();
      return;
    }

    // Move from wishlist to cart
    const w2c = target.closest('[data-wish-to-cart]');
    if (w2c) {
      addToCart(w2c.dataset.wishToCart, 1);
      return;
    }

    // Cart +/- inside drawer
    const cInc = target.closest('[data-cart-inc]');
    if (cInc) {
      const item = store.state.cart.find((i) => i.productId === cInc.dataset.cartInc);
      const prod = store.state.products.find((p) => p.id === cInc.dataset.cartInc);
      if (item && prod && item.qty < prod.stock) {
        item.qty++;
        store.saveLocal();
        updateHeaderUI();
        renderCartDrawerBody();
      }
      return;
    }
    const cDec = target.closest('[data-cart-dec]');
    if (cDec) {
      const idx = store.state.cart.findIndex((i) => i.productId === cDec.dataset.cartDec);
      if (idx >= 0) {
        store.state.cart[idx].qty--;
        if (store.state.cart[idx].qty <= 0) store.state.cart.splice(idx, 1);
        store.saveLocal();
        updateHeaderUI();
        renderCartDrawerBody();
      }
      return;
    }

    // Open Drawers / Modals
    if (target.closest('.open-wishlist-btn')) return openWishlistDrawer();
    if (target.closest('.open-cart-btn')) return openCartDrawer();
    if (target.closest('.open-orders-btn')) return openOrdersModal();
    if (target.closest('.open-auth-btn')) return openAuthModal();
    if (target.closest('.open-admin-btn') || target.closest('#auth-go-admin')) return openAdminModal();

    if (target.closest('.close-drawers-btn') || target === $('#drawer-backdrop')) return closeAllDrawers();
    if (target.closest('.close-modals-btn') || target === $('#modal-backdrop')) return closeAllModals();

    // Checkout buttons
    if (target.closest('#checkout-submit-btn')) return handleCheckout('standard');
    if (target.closest('#checkout-wa-btn')) return handleCheckout('whatsapp');
    if (target.closest('#checkout-copy-btn')) return handleCheckout('copy');

    // Refresh orders
    if (target.closest('#refresh-orders-btn')) {
      if (store.isCloudConnected) await store.pullFromSupabase();
      renderOrdersModalBody();
      showToast('Status pesanan diperbarui');
      return;
    }

    // Copy order receipt
    const copyOrd = target.closest('[data-copy-order]');
    if (copyOrd) {
      const ord = store.state.orders.find((o) => o.id === copyOrd.dataset.copyOrder);
      if (ord) {
        await navigator.clipboard.writeText(store.buildOrderText(ord));
        showToast('Struk pesanan disalin!');
      }
      return;
    }

    // Auth Logout & Discord OAuth
    if (target.closest('#auth-logout-btn')) {
      await store.signOut();
      updateHeaderUI();
      renderFooter();
      if (currentRoute === 'market') renderMarket();
      closeAllModals();
      showToast('Anda telah keluar.');
      return;
    }

    if (target.closest('#discord-oauth-btn')) {
      try {
        if ((store.state.config.discordClientId || '').trim()) store.startDiscordLogin();
        else await store.signInWithDiscord();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    // Admin Tabs
    const tabBtn = target.closest('.admin-tab');
    if (tabBtn) {
      currentAdminTab = tabBtn.dataset.tab;
      editingProductId = null;
      editingCategoryId = null;
      editingFinanceId = null;
      renderAdminTab();
      return;
    }

    // Flash Sale quick preset buttons (+1h, +3h, +6h, +12h, +24h)
    const fsPresetBtn = target.closest('[data-fs-preset]');
    if (fsPresetBtn) {
      const hours = Number(fsPresetBtn.dataset.fsPreset) || 1;
      const targetIso = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      const input = $('#fs-end-time');
      if (input) input.value = toLocalDatetimeInputValue(targetIso);
      return;
    }

    // Admin Product Edit / Delete
    const editProdBtn = target.closest('[data-edit-prod]');
    if (editProdBtn) {
      editingProductId = editProdBtn.dataset.editProd;
      renderAdminTab();
      $('#admin-tab-content')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (target.closest('#cancel-edit-prod')) {
      editingProductId = null;
      renderAdminTab();
      return;
    }
    const delProdBtn = target.closest('[data-del-prod]');
    if (delProdBtn) {
      const id = delProdBtn.dataset.delProd;
      const prod = store.state.products.find((p) => p.id === id);
      store.state.products = store.state.products.filter((p) => p.id !== id);
      store.saveLocal();
      await store.deleteProductCloud(id);
      await store.addLog(getAdminActorLabel(), `Menghapus produk: ${prod?.name || id}`);
      renderAdminTab();
      renderMarket();
      showToast('Produk dihapus');
      return;
    }

    // Admin Order Delete
    const delOrderBtn = target.closest('[data-del-order]');
    if (delOrderBtn) {
      const id = delOrderBtn.dataset.delOrder;
      store.state.orders = store.state.orders.filter((o) => o.id !== id);
      store.saveLocal();
      await store.deleteOrderCloud(id);
      await store.addLog(getAdminActorLabel(), `Menghapus order: #${id}`);
      renderAdminTab();
      showToast(`Order #${id} dihapus`);
      return;
    }

    // Admin Category Edit / Cancel
    const editCatBtn = target.closest('[data-edit-cat]');
    if (editCatBtn) {
      editingCategoryId = editCatBtn.dataset.editCat;
      renderAdminTab();
      $('#admin-tab-content')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (target.closest('#cancel-edit-cat')) {
      editingCategoryId = null;
      renderAdminTab();
      return;
    }

    // Admin Finance Edit / Cancel / Delete
    const editFinBtn = target.closest('[data-edit-fin]');
    if (editFinBtn) {
      editingFinanceId = editFinBtn.dataset.editFin;
      renderAdminTab();
      $('#admin-tab-content')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (target.closest('#cancel-edit-fin')) {
      editingFinanceId = null;
      renderAdminTab();
      return;
    }
    const delFinBtn = target.closest('[data-del-fin]');
    if (delFinBtn) {
      const id = delFinBtn.dataset.delFin;
      store.state.finance = store.state.finance.filter((f) => f.id !== id);
      store.saveLocal();
      await store.deleteFinanceCloud(id);
      await store.addLog(getAdminActorLabel(), `Menghapus transaksi keuangan: ${id}`);
      renderAdminTab();
      showToast('Transaksi keuangan dihapus');
      return;
    }

    // Admin Category Move Up / Down
    const moveCatBtn = target.closest('[data-move-cat]');
    if (moveCatBtn) {
      const id = moveCatBtn.dataset.moveCat;
      const dir = Number(moveCatBtn.dataset.moveDir);
      const list = store.state.categories;
      const idx = list.findIndex((c) => c.id === id);
      const nextIdx = idx + dir;
      if (idx >= 0 && nextIdx >= 0 && nextIdx < list.length) {
        const [moved] = list.splice(idx, 1);
        list.splice(nextIdx, 0, moved);
        store.saveLocal();
        await store.syncCategoryOrder();
        await store.addLog(getAdminActorLabel(), `Mengatur ulang urutan kategori: ${moved.name}`);
        updateHeaderUI();
        renderFooter();
        renderAdminTab();
        renderMarket();
        showToast(`Urutan "${moved.name}" diperbarui`);
      }
      return;
    }

    // Admin Category Delete
    const delCatBtn = target.closest('[data-del-cat]');
    if (delCatBtn) {
      const id = delCatBtn.dataset.delCat;
      store.state.categories = store.state.categories.filter((c) => c.id !== id);
      store.saveLocal();
      await store.deleteCategoryCloud(id);
      await store.addLog(getAdminActorLabel(), `Menghapus kategori: ${id}`);
      updateHeaderUI();
      renderFooter();
      renderAdminTab();
      renderMarket();
      showToast('Kategori dihapus');
      return;
    }

    // Admin Discord ID remove (Owner only)
    const delAdminId = target.closest('[data-del-admin-id]');
    if (delAdminId) {
      if (!isOwnerUser()) {
        showToast('Hanya Owner yang dapat mencabut akses Admin.', 'error');
        return;
      }
      const val = delAdminId.dataset.delAdminId;
      store.state.config.adminDiscordIds = store.state.config.adminDiscordIds.filter((i) => i !== val);
      store.saveLocal();
      await store.deleteAdminUserCloud(val);
      await store.addLog(getAdminActorLabel(), `Mencabut akses Admin: ${val}`);
      renderAdminTab();
      showToast(`Akses Admin ${val} dicabut`);
      return;
    }

    // Export JSON Backup
    if (target.closest('#export-json-btn')) {
      const blob = new Blob([store.exportBackupJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `broker-market-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Backup JSON berhasil diunduh');
      return;
    }

    // Push all local catalog to Supabase
    if (target.closest('#sync-to-supabase-btn')) {
      if (!store.isCloudConnected) {
        showToast('Simpan Supabase URL & Anon Key terlebih dahulu.', 'error');
        return;
      }
      try {
        for (const c of store.state.categories) await store.pushCategory(c);
        for (const p of store.state.products) await store.pushProduct(p);
        for (const o of store.state.orders) await store.pushOrder(o);
        for (const f of store.state.finance) await store.pushFinance(f);
        showToast('Seluruh data lokal berhasil disinkronkan ke Supabase!');
      } catch (err) {
        showToast('Gagal sync ke Supabase: ' + err.message, 'error');
      }
      return;
    }
  });

  // Search input
  const searchInput = $('#market-search-input');
  const clearBtn = $('#search-clear-btn');
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    clearBtn.classList.toggle('hidden', !searchQuery);
    renderMarket();
  });
  clearBtn.addEventListener('click', () => {
    searchQuery = '';
    searchInput.value = '';
    clearBtn.classList.add('hidden');
    renderMarket();
  });

  // Sort select
  $('#product-sort-select').addEventListener('change', (e) => {
    sortMode = e.target.value;
    renderMarket();
  });

  // Order status change in Admin Panel
  document.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-order-status]');
    if (sel) {
      const id = sel.dataset.orderStatus;
      const nextStatus = sel.value;
      const ord = store.state.orders.find((o) => o.id === id);
      if (!ord) return;
      const prevStatus = ord.status;
      ord.status = nextStatus;

      if (nextStatus === 'completed' && prevStatus !== 'completed') {
        const finEntry = {
          id: 'fin-' + Date.now(),
          type: 'income',
          amount: ord.total,
          note: `Pembayaran Order #${ord.id} (${ord.buyerName}) [Admin: ${getAdminActorLabel()}]`,
          createdAt: new Date().toISOString(),
        };
        store.state.finance.unshift(finEntry);
        await store.pushFinance(finEntry);
      }

      store.saveLocal();
      await store.pushOrder(ord);
      await store.addLog(getAdminActorLabel(), `Ubah status Order #${id} → ${nextStatus}`);
      showToast(`Status Order #${id} diperbarui`);
      return;
    }

    // Import JSON backup
    if (e.target.id === 'import-json-input') {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        store.importBackupJson(text);
        applyBranding();
        updateHeaderUI();
        renderFooter();
        renderMarket();
        renderAdminTab();
        showToast('Backup JSON berhasil di-restore!');
      } catch (err) {
        showToast('File JSON tidak valid: ' + err.message, 'error');
      }
      return;
    }

    // Product image file upload -> base64
    if (e.target.id === 'prod-image-file') {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const urlInput = $('#prod-image');
        if (urlInput) urlInput.value = String(reader.result || '');
        showToast('Gambar siap disimpan');
      };
      reader.readAsDataURL(file);
    }
  });

  // Form submissions
  document.addEventListener('submit', async (e) => {
    const form = e.target;

    // Admin Flash Sale Schedule Form
    if (form.id === 'admin-flashsale-form') {
      e.preventDefault();
      const active = $('#fs-active').checked;
      const rawLocal = $('#fs-end-time').value;
      const note = $('#fs-note').value.trim() || 'Harga spesial promo terbatas';
      const endIso = rawLocal ? new Date(rawLocal).toISOString() : '';

      store.state.config.flashSaleActive = active;
      store.state.config.flashSaleEndTime = endIso;
      store.state.config.flashSaleNote = note;
      store.saveLocal();
      await store.pushFlashSaleConfig();
      await store.addLog(
        store.state.user.name,
        `Atur Flash Sale (${active ? 'Aktif' : 'Nonaktif'}${endIso ? `, selesai ${fmtDate(endIso)}` : ''})`
      );
      updateFlashCountdownDisplay();
      if (currentRoute === 'market') renderMarket();
      showToast('Jadwal Flash Sale disimpan & disinkronkan!');
      return;
    }

    // Admin Product Form
    if (form.id === 'admin-product-form') {
      e.preventDefault();
      const name = $('#prod-name').value.trim();
      const categoryId = $('#prod-cat').value;
      const price = Number($('#prod-price').value) || 0;
      const origRaw = $('#prod-orig-price').value;
      const originalPrice = origRaw ? Number(origRaw) : null;
      const stock = Number($('#prod-stock').value) || 0;
      const imgVal = $('#prod-image').value.trim();
      const description = $('#prod-desc').value.trim();
      const flashSale = $('#prod-flash').checked;
      const official = $('#prod-official').checked;

      const iconMap = {
        senjata: 'weapon',
        peluru: 'ammo',
        barham: 'barham',
        'barang-disnaker': 'disnaker',
        'khusus-admin': 'admin',
      };
      const image = imgVal || makeProductSvg(name.slice(0, 14), '#10b981', iconMap[categoryId] || 'barham');

      if (editingProductId) {
        const idx = store.state.products.findIndex((p) => p.id === editingProductId);
        if (idx >= 0) {
          store.state.products[idx] = {
            ...store.state.products[idx],
            name,
            categoryId,
            price,
            originalPrice,
            stock,
            image,
            description,
            flashSale,
            official,
          };
          await store.pushProduct(store.state.products[idx]);
          await store.addLog(getAdminActorLabel(), `Memperbarui produk: ${name}`);
        }
        editingProductId = null;
        showToast('Produk berhasil diperbarui!');
      } else {
        const newProd = {
          id: 'prod-' + Date.now(),
          name,
          categoryId,
          price,
          originalPrice,
          stock,
          image,
          description,
          flashSale,
          official,
        };
        store.state.products.unshift(newProd);
        await store.pushProduct(newProd);
        await store.addLog(getAdminActorLabel(), `Menambahkan produk baru: ${name}`);
        showToast('Produk baru ditambahkan!');
      }

      store.saveLocal();
      renderAdminTab();
      renderMarket();
      return;
    }

    // Admin Category Form (Tambah / Edit)
    if (form.id === 'admin-cat-form') {
      e.preventDefault();
      const name = $('#cat-name').value.trim();
      const icon = $('#cat-icon').value.trim() || '📦';
      const description = $('#cat-desc').value.trim();
      const adminOnly = $('#cat-admin-only').checked;

      if (editingCategoryId) {
        const idx = store.state.categories.findIndex((c) => c.id === editingCategoryId);
        if (idx >= 0) {
          store.state.categories[idx] = {
            ...store.state.categories[idx],
            name,
            icon,
            description,
            adminOnly,
          };
          await store.pushCategory(store.state.categories[idx]);
          await store.addLog(getAdminActorLabel(), `Mengubah kategori: ${name}`);
        }
        editingCategoryId = null;
        showToast('Kategori berhasil diperbarui!');
      } else {
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat-' + Date.now();
        const cat = { id, name, icon, description, adminOnly };
        store.state.categories.push(cat);
        await store.pushCategory(cat);
        await store.addLog(getAdminActorLabel(), `Menambah kategori: ${name}`);
        showToast('Kategori baru ditambahkan!');
      }

      store.saveLocal();
      updateHeaderUI();
      renderFooter();
      renderAdminTab();
      renderMarket();
      return;
    }

    // Admin Finance Form (Tambah / Edit)
    if (form.id === 'admin-finance-form') {
      e.preventDefault();
      const type = $('#fin-type').value;
      const amount = Number($('#fin-amount').value) || 0;
      const note = $('#fin-note').value.trim();

      const actor = getAdminActorLabel();
      const taggedNote = `${note} [Admin: ${actor}]`;

      if (editingFinanceId) {
        const idx = store.state.finance.findIndex((f) => f.id === editingFinanceId);
        if (idx >= 0) {
          store.state.finance[idx] = {
            ...store.state.finance[idx],
            type,
            amount,
            note: taggedNote,
          };
          await store.pushFinance(store.state.finance[idx]);
          await store.addLog(actor, `Mengubah transaksi keuangan: ${note} (${fmtMoney(amount)})`);
        }
        editingFinanceId = null;
        showToast('Transaksi keuangan diperbarui!');
      } else {
        const entry = {
          id: 'fin-' + Date.now(),
          type,
          amount,
          note: taggedNote,
          createdAt: new Date().toISOString(),
        };
        store.state.finance.unshift(entry);
        await store.pushFinance(entry);
        await store.addLog(actor, `Catat keuangan (${entry.type}): ${note} — ${fmtMoney(entry.amount)}`);
        showToast('Transaksi keuangan dicatat!');
      }

      store.saveLocal();
      renderAdminTab();
      return;
    }

    // Admin Discord ID form (Owner only)
    if (form.id === 'admin-discord-add-form') {
      e.preventDefault();
      if (!isOwnerUser()) {
        showToast('Hanya Owner yang dapat memberi akses Admin.', 'error');
        return;
      }
      const id = $('#new-admin-discord').value.trim();
      if (id && !store.state.config.adminDiscordIds.includes(id)) {
        store.state.config.adminDiscordIds.push(id);
        store.saveLocal();
        await store.pushAdminUser(id);
        await store.addLog(getAdminActorLabel(), `Memberi akses Admin ke: ${id}`);
        renderAdminTab();
        showToast(`Akses Admin diberikan ke ${id}`);
      }
      return;
    }

    // Admin Settings & Hybrid Form
    if (form.id === 'admin-settings-form') {
      e.preventDefault();
      const cfg = store.state.config;
      cfg.storeName = $('#set-store-name').value.trim() || 'BROKER MARKET';
      cfg.heroFlagText = $('#set-flag-text').value.trim() || 'BROKER';
      cfg.tagline = $('#set-tagline').value.trim();
      cfg.footerCopyright = $('#set-copyright').value.trim();
      cfg.heroVideoUrl = $('#set-hero-video').value.trim();
      cfg.heroImageUrl = $('#set-hero-img').value.trim();
      cfg.flashSaleActive = $('#set-flash-active').checked;
      cfg.discordWebhookUrl = $('#set-webhook').value.trim();
      cfg.discordClientId = $('#set-discord-client').value.trim();
      cfg.whatsappNumber = $('#set-wa').value.trim();
      cfg.supabaseUrl = $('#set-sb-url').value.trim();
      cfg.supabaseAnonKey = $('#set-sb-key').value.trim();

      store.saveLocal();
      await store.initCloud();
      await store.addLog(getAdminActorLabel(), 'Memperbarui Pengaturan Market & Hybrid');
      applyBranding();
      renderFooter();
      renderMarket();
      renderAdminTab();
      showToast(
        store.isCloudConnected
          ? 'Pengaturan disimpan & terhubung ke Supabase Cloud!'
          : 'Pengaturan disimpan (Mode Statis)!'
      );
    }
  });

  // Drag & drop reorder for Categories in Admin Panel
  let draggedCatId = null;
  document.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.cat-drag-row');
    if (!row) return;
    draggedCatId = row.dataset.catId;
    row.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggedCatId);
    }
  });

  document.addEventListener('dragover', (e) => {
    const row = e.target.closest('.cat-drag-row');
    if (!row || !draggedCatId) return;
    e.preventDefault();
    $$('.cat-drag-row.drag-over').forEach((el) => el.classList.remove('drag-over'));
    if (row.dataset.catId !== draggedCatId) {
      row.classList.add('drag-over');
    }
  });

  document.addEventListener('dragleave', (e) => {
    const row = e.target.closest('.cat-drag-row');
    if (row) row.classList.remove('drag-over');
  });

  document.addEventListener('drop', async (e) => {
    const row = e.target.closest('.cat-drag-row');
    if (!row || !draggedCatId) return;
    e.preventDefault();
    const targetId = row.dataset.catId;
    $$('.cat-drag-row').forEach((el) => el.classList.remove('dragging', 'drag-over'));
    if (!targetId || targetId === draggedCatId) {
      draggedCatId = null;
      return;
    }

    const list = store.state.categories;
    const fromIdx = list.findIndex((c) => c.id === draggedCatId);
    const toIdx = list.findIndex((c) => c.id === targetId);
    draggedCatId = null;
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    store.saveLocal();
    await store.syncCategoryOrder();
    await store.addLog(getAdminActorLabel(), `Memindahkan posisi kategori: ${moved.name}`);
    updateHeaderUI();
    renderFooter();
    renderAdminTab();
    renderMarket();
    showToast(`Posisi kategori "${moved.name}" disimpan!`);
  });

  document.addEventListener('dragend', () => {
    draggedCatId = null;
    $$('.cat-drag-row').forEach((el) => el.classList.remove('dragging', 'drag-over'));
  });

  // Hash change
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace('#', '');
    setRoute(hash === 'market' ? 'market' : 'home');
  });
}

// ==================== BOOT ====================
async function boot() {
  let discordLoginMsg = null;
  try {
    const u = await store.handleDiscordRedirect();
    if (u) discordLoginMsg = [`Selamat datang, ${u.name}!${u.isAdmin ? ' ⚡ Admin' : ''}`, 'success'];
  } catch (err) {
    discordLoginMsg = [err.message, 'error'];
  }

  applyTheme();
  applyBranding();
  updateHeaderUI();
  renderFooter();
  bindEvents();
  initHeroCanvas();
  startFlashCountdown();

  const initialHash = window.location.hash.replace('#', '');
  setRoute(initialHash === 'market' ? 'market' : 'home');
  if (discordLoginMsg) showToast(...discordLoginMsg);

  // Callback Realtime: otomatis perbarui UI tanpa perlu refresh halaman
  store.onRealtimeChange(() => {
    applyBranding();
    updateHeaderUI();
    renderFooter();
    if (currentRoute === 'market') renderMarket();
    if (!$('#orders-modal').classList.contains('hidden')) renderOrdersModalBody();
    if (!$('#cart-drawer').classList.contains('hidden')) renderCartDrawerBody();
    // Jangan ganggu form jika Admin sedang mengetik input di Admin Panel
    const activeTag = document.activeElement?.tagName;
    const isTypingInAdmin =
      !$('#admin-modal').classList.contains('hidden') &&
      (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT');
    if (!$('#admin-modal').classList.contains('hidden') && !isTypingInAdmin) {
      renderAdminTab();
    }
  });

  // Coba sambungkan Supabase di background jika kredensial sudah diisi
  const connected = await store.initCloud();
  if (connected) {
    applyBranding();
    updateHeaderUI();
    renderFooter();
    if (currentRoute === 'market') renderMarket();
  }
}

boot();
