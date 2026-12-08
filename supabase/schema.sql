-- G-Creative Official Music — Supabase PostgreSQL Schema & Row-Level Security
-- Studio: G-Best Sound
-- Authorized Owner Email: geecreative246@gmail.com

create extension if not exists "pgcrypto";

-- 0. Authorized Admin Users Registry (Strictly Owner-Only)
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null unique,
  role text not null default 'owner' check (role = 'owner'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Seed the sole authorized owner
insert into public.admin_users (user_id, email, role, is_active)
select u.id, lower(u.email), 'owner', true
from auth.users u
where lower(u.email) = 'geecreative246@gmail.com'
on conflict (email) do update
  set user_id = excluded.user_id,
      role = 'owner',
      is_active = true;

-- 1. Songs Catalog
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default 'G-Creative',
  producer text not null default 'G-Best Sound',
  studio text not null default 'G-Best Sound',
  genre text not null,
  description text not null default '',
  release_date date not null default current_date,
  duration_seconds integer not null default 180 check (duration_seconds > 0),
  bpm integer not null default 108 check (bpm >= 40 and bpm <= 240),
  musical_key text not null default 'G Major',
  audio_url text not null,
  audio_path text,
  audio_format text not null check (audio_format in ('mp3', 'wav')),
  artwork_url text not null,
  cover_path text,
  is_free boolean not null default true,
  price_ngn integer not null default 0 check (price_ngn >= 0),
  published boolean not null default false,
  play_count integer not null default 0 check (play_count >= 0),
  download_count integer not null default 0 check (download_count >= 0),
  owner_email text not null default 'geecreative246@gmail.com',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ensure columns exist if upgrading an existing songs table
alter table public.songs add column if not exists studio text not null default 'G-Best Sound';
alter table public.songs add column if not exists bpm integer not null default 108;
alter table public.songs add column if not exists musical_key text not null default 'G Major';
alter table public.songs add column if not exists audio_path text;
alter table public.songs add column if not exists cover_path text;

-- 2. User Playlists
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.playlist_songs (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, song_id)
);

-- 3. Paystack Verified Purchases (Nigerian Naira NGN)
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  buyer_email text not null,
  song_id uuid not null references public.songs(id) on delete restrict,
  paystack_reference text not null unique,
  amount_ngn integer not null check (amount_ngn > 0),
  currency text not null default 'NGN',
  status text not null check (status in ('pending', 'verified', 'failed')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Download Audit Log
create table if not exists public.downloads (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  user_email text,
  download_type text not null check (download_type in ('free', 'purchased')),
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.admin_users enable row level security;
alter table public.songs enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_songs enable row level security;
alter table public.purchases enable row level security;
alter table public.downloads enable row level security;

-- Helper expression: true ONLY when JWT email is geecreative246@gmail.com AND active in public.admin_users
create or replace function public.is_authorized_owner()
returns boolean
language sql
stable
security invoker
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = auth.uid()
      and lower(au.email) = 'geecreative246@gmail.com'
      and lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and au.role = 'owner'
      and au.is_active = true
  );
$$;

-- Admin Users RLS: Users can only read their own row; mutations locked to service role
drop policy if exists "Users read own admin_users status" on public.admin_users;
create policy "Users read own admin_users status"
  on public.admin_users for select
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Songs RLS: Public reads published songs; ONLY authorized owner in admin_users can manage all songs
drop policy if exists "Public can view published songs" on public.songs;
create policy "Public can view published songs"
  on public.songs for select
  using (published = true or public.is_authorized_owner());

drop policy if exists "Only authorized owner can insert songs" on public.songs;
create policy "Only authorized owner can insert songs"
  on public.songs for insert
  with check (public.is_authorized_owner());

drop policy if exists "Only authorized owner can update songs" on public.songs;
create policy "Only authorized owner can update songs"
  on public.songs for update
  using (public.is_authorized_owner())
  with check (public.is_authorized_owner());

drop policy if exists "Only authorized owner can delete songs" on public.songs;
create policy "Only authorized owner can delete songs"
  on public.songs for delete
  using (public.is_authorized_owner());

-- Playlists RLS: Listeners manage their own playlists
drop policy if exists "Users manage own playlists" on public.playlists;
create policy "Users manage own playlists"
  on public.playlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own playlist songs" on public.playlist_songs;
create policy "Users manage own playlist songs"
  on public.playlist_songs for all
  using (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id and p.user_id = auth.uid()
    )
  );

-- Purchases RLS: Buyers view own purchases; owner views all for revenue analytics
drop policy if exists "Buyers and owner view purchases" on public.purchases;
create policy "Buyers and owner view purchases"
  on public.purchases for select
  using (
    lower(buyer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.is_authorized_owner()
  );

-- Storage Buckets & Owner-Only Upload Policies
insert into storage.buckets (id, name, public)
values ('music-audio', 'music-audio', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('album-art', 'album-art', true)
on conflict (id) do nothing;

drop policy if exists "Owner uploads audio files" on storage.objects;
create policy "Owner uploads audio files"
  on storage.objects for insert
  with check (
    bucket_id in ('music-audio', 'album-art')
    and public.is_authorized_owner()
  );

drop policy if exists "Owner updates audio and art files" on storage.objects;
create policy "Owner updates audio and art files"
  on storage.objects for update
  using (
    bucket_id in ('music-audio', 'album-art')
    and public.is_authorized_owner()
  );

drop policy if exists "Owner deletes audio and art files" on storage.objects;
create policy "Owner deletes audio and art files"
  on storage.objects for delete
  using (
    bucket_id in ('music-audio', 'album-art')
    and public.is_authorized_owner()
  );

drop policy if exists "Public reads album artwork" on storage.objects;
create policy "Public reads album artwork"
  on storage.objects for select
  using (bucket_id = 'album-art');
