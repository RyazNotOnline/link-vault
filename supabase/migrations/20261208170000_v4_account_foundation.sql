-- V4 account foundation: private profiles, case-insensitive unique usernames,
-- and hashed one-time recovery codes. Authentication credentials remain in Supabase Auth.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  username_normalized text not null,
  contact_email text,
  recovery_code_hash text not null,
  recovery_code_rotated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format
    check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  constraint profiles_username_normalized_format
    check (username_normalized ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_username_matches_normalized
    check (lower(username) = username_normalized),
  constraint profiles_username_normalized_unique unique (username_normalized)
);

alter table public.profiles enable row level security;

-- Profiles are private during the account-foundation phase. The account gateway
-- uses its server-only service role to create/read/update them. Clients cannot
-- enumerate usernames or alter recovery credentials directly.
revoke all privileges on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

-- No client-side INSERT/UPDATE/DELETE policies are intentionally provided.
-- The account-gateway Edge Function performs privileged profile operations.
