-- Link Vault V3.1: public retirement archive + owner-assigned quality rating
-- Additive only. Keeps private link_history separate and preserves existing links.

alter table public.links
  add column rating smallint;

alter table public.links
  add constraint links_rating_range
  check (rating is null or rating between 1 and 5);

create table public.link_archive (
  id bigint generated always as identity primary key,
  original_link_id uuid,
  title text not null,
  description text not null default '',
  url text not null,
  icon text not null default '🔗',
  rating smallint,
  original_created_at timestamptz,
  removed_at timestamptz not null default now(),
  constraint link_archive_rating_range
    check (rating is null or rating between 1 and 5)
);

alter table public.link_archive enable row level security;

revoke all privileges on table public.link_archive from anon, authenticated;
grant select on table public.link_archive to anon, authenticated;

create policy "Anyone can read retired links"
  on public.link_archive
  for select
  to anon, authenticated
  using (true);

create or replace function public.archive_deleted_link()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.link_archive (
    original_link_id,
    title,
    description,
    url,
    icon,
    rating,
    original_created_at,
    removed_at
  )
  values (
    old.id,
    old.title,
    coalesce(old.description, ''),
    old.url,
    coalesce(old.icon, '🔗'),
    old.rating,
    old.created_at,
    now()
  );

  return old;
end;
$function$;

revoke all on function public.archive_deleted_link() from public, anon, authenticated;

create trigger links_archive_on_delete
after delete on public.links
for each row execute function public.archive_deleted_link();
