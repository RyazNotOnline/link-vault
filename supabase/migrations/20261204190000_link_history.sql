-- Link Vault update history
-- Additive migration for an existing project. Safe to apply once after the
-- baseline schema; it does not modify or delete existing links.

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
