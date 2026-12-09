begin;
create table if not exists public.site_settings (
 id boolean primary key default true check (id = true),
 published_settings jsonb not null default '{}'::jsonb check (jsonb_typeof(published_settings) = 'object'),
 previous_settings jsonb check (previous_settings is null or jsonb_typeof(previous_settings) = 'object'),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_settings enable row level security;
revoke all on table public.site_settings from anon, authenticated;
grant select (id, published_settings, updated_at) on table public.site_settings to anon;
grant select, insert, update on table public.site_settings to authenticated;
drop policy if exists "Public can read published site settings" on public.site_settings;
create policy "Public can read published site settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "Admins can insert site settings" on public.site_settings;
create policy "Admins can insert site settings" on public.site_settings for insert to authenticated with check (public.is_admin());
drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings" on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
commit;