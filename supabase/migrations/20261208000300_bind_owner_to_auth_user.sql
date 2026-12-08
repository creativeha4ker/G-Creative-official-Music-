-- Bind database-side owner authorization to the exact Supabase Auth user.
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
    where au.user_id = (select auth.uid())
      and lower(au.email) = 'geecreative246@gmail.com'
      and lower(au.email) = lower(coalesce((select auth.jwt()) ->> 'email', ''))
      and au.role = 'owner'
      and au.is_active = true
  );
$$;
