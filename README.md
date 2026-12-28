# BROKER MARKET — Hybrid Marketplace (GitHub Pages Ready)

Marketplace roleplay modern dengan tampilan dark-first (plus Light Mode) yang mendukung **2 mode sekaligus (Hybrid)**:

1. **Mode Statis (Langsung jalan di GitHub Pages — 100% Gratis)**
   - Hero sinematik dengan bendera animasi + tombol `SHOP HERE`
   - Katalog produk, Flash Sale dengan hitung mundur, pencarian live, filter & urutkan kategori
   - Wishlist, Keranjang Belanja, Riwayat Pesanan, dan **Mode Tuhan — Admin Panel** (7 tab lengkap)
   - Checkout otomatis ke **Discord Webhook**, **WhatsApp**, atau **Salin Format Order**
   - Backup & Restore katalog lewat file JSON

2. **Mode Cloud (Opsional — Hubungkan ke Supabase)**
   - Database real-time multi-user untuk produk, stok, kategori, orderan, buku kas keuangan, dan log aktivitas
   - **Login Discord OAuth** asli melalui Supabase Auth

---

## Cara Menggunakan

### 1. Akses Admin Panel (Mode Statis)
1. Klik tombol **Masuk** di pojok kanan atas.
2. Masukkan nama karakter IC / Discord kamu.
3. Masukkan PIN Admin default: **`1234`** (bisa diganti di Admin Panel → tab **Kelola Admin**).
4. Klik tombol **`⚡ Admin`** untuk membuka **Mode Tuhan — Admin Panel**.

### 2. Mengaktifkan Notifikasi Discord Webhook / WhatsApp (Opsi 1)
Buka **Admin Panel → Pengaturan & Hybrid**, lalu isi:
- **Discord Webhook URL** (buat di Discord Server → Edit Channel → Integrations → Webhooks)
- **Nomor WhatsApp** (format internasional tanpa `+`, contoh `6281234567890`)

Atau edit langsung nilai default di file `config.js` agar berlaku untuk semua pengunjung GitHub Pages.

### 3. Mengaktifkan Supabase & Login Discord OAuth (Opsi 2)
1. Buat project gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** di Supabase, salin isi file `supabase-schema.sql`, lalu klik **Run**.
3. (Opsional untuk Login Discord) Buka **Authentication → Providers → Discord** di Supabase, aktifkan, lalu masukkan Client ID & Secret dari Discord Developer Portal.
4. Salin **Project URL** dan **Anon Public Key** dari Supabase (**Project Settings → API**), lalu masukkan ke `config.js` (agar otomatis aktif untuk semua pengunjung) atau di **Admin Panel → Pengaturan & Hybrid**.
5. Klik **Push Data Lokal ke Supabase** untuk mengunggah katalog awal.
