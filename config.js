/**
 * BROKER MARKET — Konfigurasi Awal (Mode Hybrid)
 * ------------------------------------------------------------------
 * 1. Mode Statis (Default di GitHub Pages):
 *    Langsung jalan tanpa server! Data disimpan di localStorage browser.
 *    Isi `discordWebhookUrl` atau `whatsappNumber` agar checkout otomatis
 *    terkirim ke Discord / WhatsApp kamu.
 *
 * 2. Mode Cloud (Supabase):
 *    Isi `supabaseUrl` & `supabaseAnonKey` (atau atur langsung dari
 *    Admin Panel -> tab "Pengaturan & Hybrid") untuk mengaktifkan
 *    database real-time, sinkronisasi multi-user, dan Login Discord OAuth.
 */
export const DEFAULT_CONFIG = {
  storeName: 'BROKER MARKET',
  heroFlagText: 'BROKER',
  tagline: 'Uang IC AEEEEE · Transaksi Cepat & Aman',
  footerDescription:
    'Marketplace roleplay terpercaya untuk kebutuhan senjata, amunisi, barham, dan material disnaker dengan sistem transaksi cepat.',
  footerCopyright: '© 2026 BROKER MARKET. Seluruh hak cipta dilindungi. · Uang IC AEEEEE',

  // Logo brand di header (kosongkan untuk ikon SVG default)
  logoUrl: './assets/broker-logo.jpg',

  // Opsional: ganti hero dengan video (.mp4) atau gambar banner
  heroVideoUrl: './assets/home-video.mp4',
  heroImageUrl: '',

  // Login Discord (langsung, tanpa server). Ambil dari https://discord.com/developers/applications
  // Tambahkan Redirect URI: https://wildanakbarf.github.io/broker-market-pages/ di tab OAuth2
  discordClientId: '1586574973823094796',
  requireLoginToCheckout: true,

  // Opsi 1 (Statis): Notifikasi checkout otomatis
  discordWebhookUrl: '',
  whatsappNumber: '', // Format internasional tanpa +, contoh: 6281234567890

  // Opsi 2 (Cloud): Integrasi Supabase
  supabaseUrl: 'https://cczfnwumedcytroshmcg.supabase.co',
  supabaseAnonKey: 'sb_publishable_mhR3WXCqy_pMaws_jEQiPw_raoFuF2t',

  // Pengaturan Flash Sale
  flashSaleActive: true,
  flashSaleHoursLeft: 3,
  flashSaleEndTime: '', // ISO timestamp (diatur dari Admin Panel -> Produk & Stok)
  flashSaleNote: 'Harga spesial promo terbatas',

  // Hak Akses Role (Owner bisa memberi/mencabut akses Admin di Panel Admin -> Kelola Admin)
  ownerDiscordIds: ['1280418917122314240'],
  adminDiscordIds: [],
};
