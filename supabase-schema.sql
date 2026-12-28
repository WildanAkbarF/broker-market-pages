-- ============================================================================
-- BROKER MARKET — Supabase Schema (Jalankan di Supabase SQL Editor)
-- Mengaktifkan Mode Cloud: sinkronisasi multi-user, stok real-time,
-- riwayat order terpusat, keuangan, log aktivitas, dan Login Discord OAuth.
-- ============================================================================

create table if not exists public.categories (
  id text primary key,
  name text not null,
  icon text default '📦',
  description text default '',
  admin_only boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.products (
  id text primary key,
  name text not null,
  category_id text references public.categories(id) on delete set null,
  price numeric not null default 0,
  original_price numeric,
  stock integer not null default 0,
  flash_sale boolean default false,
  official boolean default true,
  description text default '',
  image text default '',
  created_at timestamptz default now()
);

create table if not exists public.orders (
  id text primary key,
  buyer_name text not null,
  discord_id text default '',
  note text default '',
  items jsonb not null default '[]'::jsonb,
  total numeric not null default 0,
  status text not null default 'pending',
  created_at timestamptz default now()
);

create table if not exists public.finance_logs (
  id text primary key,
  type text not null check (type in ('income', 'expense')),
  amount numeric not null default 0,
  note text default '',
  created_at timestamptz default now()
);

create table if not exists public.activity_logs (
  id text primary key,
  actor text not null,
  action text not null,
  created_at timestamptz default now()
);

-- Aktifkan Row Level Security (RLS)
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.finance_logs enable row level security;
alter table public.activity_logs enable row level security;

-- Policy dasar (untuk setup cepat; bisa diperketat berdasarkan auth.uid() / admin_ids)
create policy "Public read categories" on public.categories for select using (true);
create policy "Public write categories" on public.categories for all using (true) with check (true);

create policy "Public read products" on public.products for select using (true);
create policy "Public write products" on public.products for all using (true) with check (true);

create policy "Public read orders" on public.orders for select using (true);
create policy "Public write orders" on public.orders for all using (true) with check (true);

create policy "Public read finance" on public.finance_logs for select using (true);
create policy "Public write finance" on public.finance_logs for all using (true) with check (true);

create policy "Public read logs" on public.activity_logs for select using (true);
create policy "Public write logs" on public.activity_logs for all using (true) with check (true);
