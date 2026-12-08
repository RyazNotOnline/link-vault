# Link Vault V4 account foundation

This branch introduces the private profile schema and the server-side account gateway. It does not change the public collection or the existing admin sign-in.

## Account model

- Supabase Auth remains responsible for password hashing and sessions.
- Users choose a 3–20 character username containing letters, numbers, or underscores.
- Username uniqueness is enforced by a database unique constraint on the lowercase normalized username.
- Email is optional profile contact information only; it is not used for sign-in or password recovery in this version. The gateway uses an internal, non-deliverable Auth email alias.
- A random recovery code is shown once at registration. Only a peppered SHA-256 digest is stored.
- Recovery changes the password and rotates the recovery code. The replacement code is shown once.
- Profile rows are private; clients cannot create, modify, delete, or enumerate profiles directly.
- The existing admin Auth account and admin allowlist remain separate and unchanged.

## Supabase setup required before enabling the frontend

1. Apply the additive migration in `supabase/migrations/20261208170000_v4_account_foundation.sql`.
2. Deploy the Edge Function in `supabase/functions/account-gateway`.
3. Ensure the Edge Function has the platform-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` secrets. The service-role key must remain server-side and must never be added to frontend files.
4. Set the Edge Function secret `ACCOUNT_RECOVERY_PEPPER` to a long random value and keep it private. Do not put it in frontend code.
5. Deploy the function with JWT verification disabled because registration and sign-in happen before a user has a session. The function enforces its own origin and input checks.
6. Test registration, duplicate usernames with different capitalization, sign-in, recovery-code rotation, and the existing admin sign-in before enabling public registration.

The recovery code is the only password-recovery path for accounts without a verified email. Users must save it securely. It cannot be retrieved later.

## Important next step

The public account UI is intentionally not wired up in this foundation commit. It should be added only after the migration and Edge Function are deployed and tested, so users never see a signup form that cannot complete registration.
