-- Persist playlist ownership and readable purchase metadata without deleting existing rows.
alter table public.playlists alter column user_id drop not null;
alter table public.playlists add column if not exists owner_email text;
alter table public.playlists add column if not exists is_public boolean not null default false;
update public.playlists set owner_email = 'public@gcreativemusic.com' where owner_email is null;
alter table public.purchases add column if not exists song_title text not null default '';
create index if not exists playlists_owner_email_idx on public.playlists (lower(owner_email));
create index if not exists purchases_buyer_email_idx on public.purchases (lower(buyer_email));
create index if not exists purchases_song_status_idx on public.purchases (song_id, status);
drop policy if exists "Users manage own playlists" on public.playlists;
create policy "Users manage own playlists"
  on public.playlists for all
  using (auth.uid() = user_id or (is_public = true and auth.uid() is not null))
  with check (auth.uid() = user_id);
drop policy if exists "Users manage own playlist songs" on public.playlist_songs;
create policy "Users manage own playlist songs"
  on public.playlist_songs for all
  using (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id
        and (p.user_id = auth.uid() or (p.is_public = true and auth.uid() is not null))
    )
  )
  with check (
    exists (
      select 1 from public.playlists p
      where p.id = playlist_id and p.user_id = auth.uid()
    )
  );
