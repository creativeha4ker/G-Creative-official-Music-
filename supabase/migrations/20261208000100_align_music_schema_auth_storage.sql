-- Safe additive alignment for the existing G-Creative Supabase project.
-- No tables or existing columns are dropped; legacy music bucket and paths are retained.

create extension if not exists pgcrypto;

-- Keep the existing admin_users.user_id primary key and existing owner row.
alter table public.admin_users add column if not exists email text;
alter table public.admin_users add column if not exists role text not null default 'owner';
alter table public.admin_users add column if not exists is_active boolean not null default true;
update public.admin_users au
set email = coalesce(au.email, u.email),
    role = 'owner',
    is_active = true
from auth.users u
where u.id = au.user_id
  and lower(u.email) = 'geecreative246@gmail.com';
create unique index if not exists admin_users_email_uidx on public.admin_users(email);

-- Preserve the legacy song columns (audio_path, cover_path) while adding the
-- richer fields expected by the current application.
alter table public.songs add column if not exists producer text not null default 'G-Best Sound';
alter table public.songs add column if not exists studio text not null default 'G-Best Sound';
alter table public.songs add column if not exists release_date date not null default current_date;
alter table public.songs add column if not exists duration_seconds integer not null default 180;
alter table public.songs add column if not exists bpm integer not null default 108;
alter table public.songs add column if not exists musical_key text not null default 'G Major';
alter table public.songs add column if not exists audio_url text;
alter table public.songs add column if not exists audio_format text not null default 'wav';
alter table public.songs add column if not exists artwork_url text;
alter table public.songs add column if not exists is_free boolean not null default true;
alter table public.songs add column if not exists price_ngn integer not null default 0;
alter table public.songs add column if not exists play_count integer not null default 0;
alter table public.songs add column if not exists download_count integer not null default 0;
alter table public.songs add column if not exists owner_email text not null default 'geecreative246@gmail.com';
alter table public.songs add column if not exists updated_at timestamptz not null default now();
alter table public.songs add column if not exists audio_path text;
alter table public.songs add column if not exists cover_path text;

update public.songs
set audio_url = coalesce(audio_url, audio_path),
    artwork_url = coalesce(artwork_url, cover_path),
    producer = coalesce(producer, 'G-Best Sound'),
    studio = coalesce(studio, 'G-Best Sound'),
    owner_email = coalesce(owner_email, 'geecreative246@gmail.com');

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'songs_audio_format_check'
      and conrelid = 'public.songs'::regclass
  ) then
    alter table public.songs
      add constraint songs_audio_format_check check (audio_format in ('mp3', 'wav'));
  end if;
end $$;

create index if not exists songs_published_created_at_idx
  on public.songs(published, created_at desc);

-- Supporting tables used by the platform. CREATE IF NOT EXISTS leaves existing
-- records and definitions untouched.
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

create table if not exists public.downloads (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  user_email text,
  download_type text not null check (download_type in ('free', 'purchased')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.songs enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_songs enable row level security;
alter table public.purchases enable row level security;
alter table public.downloads enable row level security;

-- RLS-safe owner predicates. They deliberately run as the caller, not SECURITY DEFINER.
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
    where lower(au.email) = 'geecreative246@gmail.com'
      and lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and au.role = 'owner'
      and au.is_active = true
  );
$$;

create or replace function public.is_music_admin()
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

revoke all on function public.is_authorized_owner() from public;
revoke all on function public.is_music_admin() from public;
grant execute on function public.is_authorized_owner() to authenticated;
grant execute on function public.is_music_admin() to authenticated;

drop policy if exists "Owner can read own admin registry" on public.admin_users;
create policy "Owner can read own admin registry"
  on public.admin_users for select to authenticated
  using (
    user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- The existing song policies are preserved. Add owner policies with the
-- application helper so fresh installations and upgraded installations agree.
drop policy if exists "G-Creative owner can view all songs" on public.songs;
create policy "G-Creative owner can view all songs"
  on public.songs for select to authenticated
  using (public.is_authorized_owner());

drop policy if exists "G-Creative owner can insert songs" on public.songs;
create policy "G-Creative owner can insert songs"
  on public.songs for insert to authenticated
  with check (public.is_authorized_owner());

drop policy if exists "G-Creative owner can update songs" on public.songs;
create policy "G-Creative owner can update songs"
  on public.songs for update to authenticated
  using (public.is_authorized_owner())
  with check (public.is_authorized_owner());

drop policy if exists "G-Creative owner can delete songs" on public.songs;
create policy "G-Creative owner can delete songs"
  on public.songs for delete to authenticated
  using (public.is_authorized_owner());

drop policy if exists "Listeners read published songs" on public.songs;
create policy "Listeners read published songs"
  on public.songs for select to anon, authenticated
  using (published = true);

drop policy if exists "Users manage own playlists" on public.playlists;
create policy "Users manage own playlists"
  on public.playlists for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own playlist songs" on public.playlist_songs;
create policy "Users manage own playlist songs"
  on public.playlist_songs for all to authenticated
  using (
    exists (select 1 from public.playlists p
            where p.id = playlist_id and p.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.playlists p
            where p.id = playlist_id and p.user_id = auth.uid())
  );

drop policy if exists "Buyers and owner view purchases" on public.purchases;
create policy "Buyers and owner view purchases"
  on public.purchases for select to authenticated
  using (
    lower(buyer_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.is_authorized_owner()
  );

drop policy if exists "Owner views downloads" on public.downloads;
create policy "Owner views downloads"
  on public.downloads for select to authenticated
  using (public.is_authorized_owner());

-- Add the buckets expected by the current server. The original public 'music'
-- bucket is intentionally left untouched.
insert into storage.buckets (id, name, public)
values ('music-audio', 'music-audio', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('album-art', 'album-art', true)
on conflict (id) do nothing;

drop policy if exists "G-Creative owner uploads audio" on storage.objects;
create policy "G-Creative owner uploads audio"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('music-audio', 'album-art') and public.is_music_admin());

drop policy if exists "G-Creative owner updates audio" on storage.objects;
create policy "G-Creative owner updates audio"
  on storage.objects for update to authenticated
  using (bucket_id in ('music-audio', 'album-art') and public.is_music_admin())
  with check (bucket_id in ('music-audio', 'album-art') and public.is_music_admin());

drop policy if exists "G-Creative owner deletes audio" on storage.objects;
create policy "G-Creative owner deletes audio"
  on storage.objects for delete to authenticated
  using (bucket_id in ('music-audio', 'album-art') and public.is_music_admin());

drop policy if exists "Public reads album artwork" on storage.objects;
create policy "Public reads album artwork"
  on storage.objects for select to public
  using (bucket_id = 'album-art');
