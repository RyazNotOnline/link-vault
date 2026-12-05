-- Link Vault link status snapshots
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

create policy "Admins can read link checks"
  on public.link_checks
  for select
  to authenticated
  using ((select public.is_admin()));
