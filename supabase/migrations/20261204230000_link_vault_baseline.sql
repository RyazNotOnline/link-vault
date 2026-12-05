-- Link Vault baseline schema
-- Recreates the application tables and access rules observed in the existing
-- Supabase project. This is a fresh-project baseline; do NOT run it against
-- the already-provisioned project because the tables and policies exist there.

create table public.admin_users (
  user_id uuid not null,
  constraint admin_users_pkey primary key (user_id),
  constraint admin_users_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade
);

create table public.links (
  id uuid not null default gen_random_uuid(),
  title text not null,
  description text default ''::text,
  url text not null,
  icon text default '🔗'::text,
  featured boolean default false,
  sort_order integer default 0,
  is_active boolean default true,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint links_pkey primary key (id),
  constraint links_url_check check (url ~ '^https?://'::text)
);

alter table public.admin_users enable row level security;
alter table public.links enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$function$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create policy "Admins can delete links"
  on public.links
  for delete
  to authenticated
  using ((select public.is_admin()));

create policy "Admins can insert links"
  on public.links
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "Admins can update links"
  on public.links
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Read active links"
  on public.links
  for select
  to anon, authenticated
  using (is_active = true or (select public.is_admin()));

revoke all privileges on table public.admin_users from anon, authenticated;
revoke all privileges on table public.links from anon, authenticated;

grant select on table public.links to anon;
grant select, insert, update, delete on table public.links to authenticated;


-- Update history is included in the fresh-project baseline.
-- Link Vault update history
create table public.link_history (
  id bigint generated always as identity primary key,
  link_id uuid,
  action text not null check (action in ('added', 'edited', 'deleted')),
  actor_id uuid,
  changed_at timestamptz not null default now(),
  old_data jsonb,
  new_data jsonb
);

alter table public.link_history enable row level security;

revoke all privileges on table public.link_history from anon, authenticated;
grant select on table public.link_history to authenticated;

create policy "Admins can read link history"
  on public.link_history
  for select
  to authenticated
  using ((select public.is_admin()));

create or replace function public.capture_link_history()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    insert into public.link_history (link_id, action, actor_id, new_data)
    values (new.id, 'added', (select auth.uid()), to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    if to_jsonb(old) is distinct from to_jsonb(new) then
      insert into public.link_history (link_id, action, actor_id, old_data, new_data)
      values (new.id, 'edited', (select auth.uid()), to_jsonb(old), to_jsonb(new));
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.link_history (link_id, action, actor_id, old_data)
    values (old.id, 'deleted', (select auth.uid()), to_jsonb(old));
    return old;
  end if;
  return null;
end;
$function$;

revoke all on function public.capture_link_history() from public, anon, authenticated;

create trigger links_capture_history
after insert or update or delete on public.links
for each row execute function public.capture_link_history();


-- Privacy-conscious daily click aggregates (included in fresh-project baseline).
create table public.link_click_analytics (
  link_id uuid not null,
  link_title text not null,
  click_date date not null default (timezone('utc', now())::date),
  clicks bigint not null default 0 check (clicks >= 0),
  constraint link_click_analytics_pkey primary key (link_id, click_date)
);
alter table public.link_click_analytics enable row level security;
revoke all privileges on table public.link_click_analytics from anon, authenticated;
grant select on table public.link_click_analytics to authenticated;
create policy "Admins can read click analytics" on public.link_click_analytics
  for select to authenticated using ((select public.is_admin()));
create or replace function public.record_link_click(p_link_id uuid)
returns void language plpgsql security definer set search_path to '' as $function$
declare active_title text;
begin
  select title into active_title from public.links where id = p_link_id and is_active = true;
  if active_title is null then return; end if;
  insert into public.link_click_analytics (link_id, link_title, click_date, clicks)
  values (p_link_id, active_title, timezone('utc', now())::date, 1)
  on conflict (link_id, click_date) do update set
    clicks = public.link_click_analytics.clicks + 1, link_title = excluded.link_title;
end;
$function$;
revoke all on function public.record_link_click(uuid) from public;
grant execute on function public.record_link_click(uuid) to anon, authenticated;

-- Admin-only status snapshots written by the check-links Edge Function.
create table public.link_checks (
  link_id uuid primary key references public.links(id) on delete cascade,
  status text not null check (status in ('online', 'redirect', 'unavailable', 'error')),
  status_code integer,
  response_ms integer,
  checked_at timestamptz not null default now(),
  error_message text
);
alter table public.link_checks enable row level security;
revoke all privileges on table public.link_checks from anon, authenticated;
grant select on table public.link_checks to authenticated;
create policy "Admins can read link checks" on public.link_checks
  for select to authenticated using ((select public.is_admin()));
