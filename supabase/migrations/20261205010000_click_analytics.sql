-- Link Vault privacy-conscious click analytics
-- Stores only aggregate daily counts per link. No visitor identifiers, IPs, or user agents.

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

create policy "Admins can read click analytics"
  on public.link_click_analytics
  for select
  to authenticated
  using ((select public.is_admin()));

create or replace function public.record_link_click(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  active_title text;
begin
  select title into active_title
  from public.links
  where id = p_link_id and is_active = true;

  if active_title is null then
    return;
  end if;

  insert into public.link_click_analytics (link_id, link_title, click_date, clicks)
  values (p_link_id, active_title, timezone('utc', now())::date, 1)
  on conflict (link_id, click_date)
  do update set
    clicks = public.link_click_analytics.clicks + 1,
    link_title = excluded.link_title;
end;
$function$;

revoke all on function public.record_link_click(uuid) from public;
grant execute on function public.record_link_click(uuid) to anon, authenticated;
