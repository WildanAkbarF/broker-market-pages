/**
 * Default data katalog & generator thumbnail SVG crisp (tanpa external dependency)
 */

export function makeProductSvg(label, accent = '#10b981', iconType = 'weapon') {
  const icons = {
    weapon: `<path d="M55 82 L145 82 L160 66 L195 66 L195 86 L158 96 L150 116 L132 116 L138 96 L92 96 L84 126 L62 126 L70 96 L55 96 Z" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="3" stroke-linejoin="round"/>`,
    ammo: `<g stroke="${accent}" stroke-width="2.6" fill="${accent}" fill-opacity="0.2"><rect x="74" y="62" width="18" height="58" rx="4"/><path d="M74 62 Q83 38 92 62"/><rect x="111" y="54" width="18" height="66" rx="4"/><path d="M111 54 Q120 30 129 54"/><rect x="148" y="62" width="18" height="58" rx="4"/><path d="M148 62 Q157 38 166 62"/></g>`,
    barham: `<g stroke="${accent}" stroke-width="2.6" fill="${accent}" fill-opacity="0.18"><path d="M70 72 L120 46 L170 72 L170 118 L120 144 L70 118 Z"/><path d="M70 72 L120 98 L170 72 M120 98 L120 144"/></g>`,
    disnaker: `<g stroke="${accent}" stroke-width="2.6" fill="${accent}" fill-opacity="0.18"><circle cx="120" cy="90" r="32"/><circle cx="120" cy="90" r="12" fill="#0d1117"/><path d="M120 48 V58 M120 122 V132 M78 90 H88 M152 90 H162 M90 60 L97 67 M143 113 L150 120 M150 60 L143 67 M97 113 L90 120"/></g>`,
    admin: `<g stroke="${accent}" stroke-width="2.6" fill="${accent}" fill-opacity="0.2"><path d="M120 46 L166 64 V98 C166 124 146 142 120 150 C94 142 74 124 74 98 V64 Z"/><path d="M120 74 L112 96 H124 L118 116 L134 90 H122 Z" fill="${accent}"/></g>`,
  };

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
    <defs>
      <radialGradient id="bg" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#0b0f17" stop-opacity="1"/>
      </radialGradient>
    </defs>
    <rect width="240" height="180" fill="#0b0f17"/>
    <rect width="240" height="180" fill="url(#bg)"/>
    <path d="M0 145 H240" stroke="${accent}" stroke-opacity="0.18" stroke-width="1"/>
    ${icons[iconType] || icons.weapon}
    <text x="120" y="164" text-anchor="middle" fill="#cbd5e1" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="700" letter-spacing="1.5">${label.toUpperCase()}</text>
  </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_CATEGORIES = [
  {
    id: 'senjata',
    name: 'Senjata',
    icon: '🔫',
    description: 'Pistol, SMG, & Rifle taktis',
    adminOnly: false,
  },
  {
    id: 'peluru',
    name: 'Peluru',
    icon: '🎯',
    description: 'Amunisi kaliber 9mm hingga 7.62',
    adminOnly: false,
  },
  {
    id: 'barham',
    name: 'Barham',
    icon: '📦',
    description: 'Perlengkapan khusus & taktis',
    adminOnly: false,
  },
  {
    id: 'barang-disnaker',
    name: 'Barang Disnaker',
    icon: '⚙️',
    description: 'Material crafting & bahan baku',
    adminOnly: false,
  },
  {
    id: 'khusus-admin',
    name: 'Khusus Admin',
    icon: '🔒',
    description: 'Item eksklusif akses admin',
    adminOnly: true,
  },
];

export const DEFAULT_PRODUCTS = [
  {
    id: 'prod-pistol-50',
    name: 'Pistol .50 Tactical',
    categoryId: 'senjata',
    price: 45000,
    originalPrice: 55000,
    stock: 8,
    flashSale: true,
    official: true,
    description: 'Sidearm kaliber .50 presisi tinggi dengan grip anti-slip.',
    image: makeProductSvg('Pistol .50', '#10b981', 'weapon'),
  },
  {
    id: 'prod-smg-micro',
    name: 'Micro SMG Compact',
    categoryId: 'senjata',
    price: 82000,
    originalPrice: 95000,
    stock: 5,
    flashSale: true,
    official: true,
    description: 'Rate of fire cepat untuk pertempuran jarak dekat.',
    image: makeProductSvg('Micro SMG', '#10b981', 'weapon'),
  },
  {
    id: 'prod-ammo-9mm',
    name: 'Box Peluru 9mm (x100)',
    categoryId: 'peluru',
    price: 9500,
    originalPrice: 12000,
    stock: 42,
    flashSale: true,
    official: true,
    description: 'Satu kotak berisi 100 butir amunisi 9mm standar.',
    image: makeProductSvg('Ammo 9mm', '#38bdf8', 'ammo'),
  },
  {
    id: 'prod-combat-pistol',
    name: 'Combat Pistol MK2',
    categoryId: 'senjata',
    price: 38000,
    originalPrice: null,
    stock: 15,
    flashSale: false,
    official: true,
    description: 'Pistol standar operasional yang stabil dan mudah dikontrol.',
    image: makeProductSvg('Combat MK2', '#10b981', 'weapon'),
  },
  {
    id: 'prod-heavy-pistol',
    name: 'Heavy Pistol Custom',
    categoryId: 'senjata',
    price: 52000,
    originalPrice: null,
    stock: 10,
    flashSale: false,
    official: true,
    description: 'Daya henti besar dengan finishing matte gelap.',
    image: makeProductSvg('Heavy Pistol', '#10b981', 'weapon'),
  },
  {
    id: 'prod-carbine-rifle',
    name: 'Carbine Rifle Spec-Ops',
    categoryId: 'senjata',
    price: 165000,
    originalPrice: null,
    stock: 4,
    flashSale: false,
    official: true,
    description: 'Senapan serbu jarak menengah dengan akurasi maksimal.',
    image: makeProductSvg('Carbine Rifle', '#10b981', 'weapon'),
  },
  {
    id: 'prod-ammo-50',
    name: 'Box Peluru .50 Cal (x50)',
    categoryId: 'peluru',
    price: 14500,
    originalPrice: null,
    stock: 30,
    flashSale: false,
    official: true,
    description: 'Amunisi kaliber besar khusus Pistol .50 & Heavy.',
    image: makeProductSvg('Ammo .50', '#38bdf8', 'ammo'),
  },
  {
    id: 'prod-ammo-556',
    name: 'Box Peluru 5.56mm (x100)',
    categoryId: 'peluru',
    price: 22000,
    originalPrice: null,
    stock: 25,
    flashSale: false,
    official: true,
    description: 'Amunisi rifle 5.56mm kualitas pabrik.',
    image: makeProductSvg('Ammo 5.56', '#38bdf8', 'ammo'),
  },
  {
    id: 'prod-vest-heavy',
    name: 'Heavy Kevlar Vest',
    categoryId: 'barham',
    price: 18500,
    originalPrice: null,
    stock: 20,
    flashSale: false,
    official: true,
    description: 'Rompi anti peluru level maksimal untuk perlindungan penuh.',
    image: makeProductSvg('Kevlar Vest', '#a855f7', 'barham'),
  },
  {
    id: 'prod-lockpick-pro',
    name: 'Advanced Lockpick Kit',
    categoryId: 'barham',
    price: 7500,
    originalPrice: null,
    stock: 35,
    flashSale: false,
    official: true,
    description: 'Set alat pembuka kunci profesional berbahan baja ringan.',
    image: makeProductSvg('Lockpick Kit', '#a855f7', 'barham'),
  },
  {
    id: 'prod-radio-encrypted',
    name: 'Radio Taktis Terenkripsi',
    categoryId: 'barham',
    price: 12000,
    originalPrice: null,
    stock: 18,
    flashSale: false,
    official: true,
    description: 'Komunikasi jarak jauh bebas gangguan frekuensi.',
    image: makeProductSvg('Radio Taktis', '#a855f7', 'barham'),
  },
  {
    id: 'prod-besi-batangan',
    name: 'Besi Batangan (x50)',
    categoryId: 'barang-disnaker',
    price: 6500,
    originalPrice: null,
    stock: 90,
    flashSale: false,
    official: true,
    description: 'Bahan dasar utama untuk crafting komponen logam.',
    image: makeProductSvg('Besi x50', '#f59e0b', 'disnaker'),
  },
  {
    id: 'prod-komponen-elektronik',
    name: 'Komponen Elektronik (x25)',
    categoryId: 'barang-disnaker',
    price: 11000,
    originalPrice: null,
    stock: 55,
    flashSale: false,
    official: true,
    description: 'Chip dan rangkaian presisi untuk perakitan lanjutan.',
    image: makeProductSvg('Elektronik x25', '#f59e0b', 'disnaker'),
  },
  {
    id: 'prod-admin-supply',
    name: 'Admin Tactical Crate',
    categoryId: 'khusus-admin',
    price: 1,
    originalPrice: null,
    stock: 99,
    flashSale: false,
    official: true,
    description: 'Paket suplai khusus pengelola server & admin BROKER.',
    image: makeProductSvg('Admin Crate', '#f59e0b', 'admin'),
  },
];

export const DEFAULT_FINANCE = [
  {
    id: 'fin-init-1',
    type: 'income',
    amount: 245000,
    note: 'Saldo awal kas BROKER MARKET',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'fin-init-2',
    type: 'expense',
    amount: 45000,
    note: 'Restock amunisi & kevlar gudang',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
];

export const DEFAULT_LOGS = [
  {
    id: 'log-init-1',
    actor: 'System',
    action: 'Marketplace BROKER MARKET diinisialisasi dalam Mode Hybrid.',
    createdAt: new Date().toISOString(),
  },
];
