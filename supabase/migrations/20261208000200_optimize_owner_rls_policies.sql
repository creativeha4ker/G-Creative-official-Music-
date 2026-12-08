-- Tighten and de-duplicate policies after the schema alignment.
-- Existing legacy song policies are retained; their helper now enforces the
-- same owner email, auth user id, role, and active flag.

drop policy if exists "G-Creative owner can view all songs" on public.songs;
drop policy if exists "G-Creative owner can insert songs" on public.songs;
drop policy if exists "G-Creative owner can update songs" on public.songs;
drop policy if exists "G-Creative owner can delete songs" on public.songs;
drop policy if exists "Listeners read published songs" on public.songs;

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
      and lower(au.email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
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
    where au.user_id = (select auth.uid())
      and lower(au.email) = 'geecreative246@gmail.com'
      and lower(au.email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      and au.role = 'owner'
      and au.is_active = true
  );
$$;

drop policy if exists "Owner can read own admin registry" on public.admin_users;
create policy "Owner can read own admin registry"
  on public.admin_users for select to authenticated
  using (
    user_id = (select auth.uid())
    and lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
  );

drop policy if exists "Users manage own playlists" on public.playlists;
create policy "Users manage own playlists"
  on public.playlists for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users manage own playlist songs" on public.playlist_songs;
create policy "Users manage own playlist songs"
  on public.playlist_songs for all to authenticated
  using (
    exists (select 1 from public.playlists p
            where p.id = playlist_id and p.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.playlists p
            where p.id = playlist_id and p.user_id = (select auth.uid()))
  );

drop policy if exists "Buyers and owner view purchases" on public.purchases;
create policy "Buyers and owner view purchases"
  on public.purchases for select to authenticated
  using (
    lower(buyer_email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
    or public.is_authorized_owner()
  );
