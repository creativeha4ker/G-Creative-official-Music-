-- Consolidate public and owner song reads without weakening either audience.
drop policy if exists "Admins can view all songs" on public.songs;
drop policy if exists "Public can view published songs" on public.songs;

drop policy if exists "Anonymous users read published songs" on public.songs;
create policy "Anonymous users read published songs"
  on public.songs for select to anon
  using (published = true);

drop policy if exists "Authenticated users read published songs and owner catalog" on public.songs;
create policy "Authenticated users read published songs and owner catalog"
  on public.songs for select to authenticated
  using (published = true or public.is_music_admin());
