# Privacy, account deletion, and legal readiness (Task 14)

Technical foundation for account deletion, personal-data export, consent
recording, and public legal pages. **Not legal certification.**

## Product behaviour summary

- Self-service deletion for non-admin users from `/settings/security`
- Typed `DELETE` confirmation + recent authentication + password re-entry for email identities
- Administrators are blocked from the normal deletion workflow
- Personal-data JSON export (no secrets / MFA / R2 keys)
- Versioned Terms/Privacy acceptance recorded at signup/onboarding
- Public routes: `/privacy`, `/terms`, `/cookies`, `/copyright`

## Account deletion order (schema-driven)

1. Resolve user exclusively from validated session (`requireUser`)
2. Block `user_roles.admin`
3. `requireRecentAuthentication`
4. Password verification for email identities; OAuth-only uses recent interactive auth (no recovery codes)
5. `begin_own_account_deletion` RPC (idempotent in-progress marker)
6. `auth.admin.deleteUser` via server-only admin client
7. Mark deletion completed (service role RPC)
8. Global sign-out / cookie clear

**Why this order:** application FKs already cascade personal rows when `auth.users` is deleted, and null catalogue attribution (`created_by` / `uploaded_by`). Auth deletion cannot share a Postgres transaction with R2, but **no user-owned R2 assets exist** today. Catalogue R2 objects are never deleted here.

## Failure / retry

- Retry of `begin_own_account_deletion` reuses the open in-progress row
- Auth `user not found` after a prior success is treated as success
- Errors remain generic; logs use request IDs without PII
- Retries cannot target another user ID (session-bound)

## Future re-consent

Bump `TERMS_VERSION` / `PRIVACY_VERSION`. Require explicit acceptance (for example onboarding or a dedicated gate) and append new `legal_consent_records` rows. Do not treat browsing as acceptance.

## Contact configuration

Set non-secret:

- `PUBLIC_SUPPORT_EMAIL`
- `PUBLIC_PRIVACY_EMAIL`
- `PUBLIC_COPYRIGHT_EMAIL`

Optional browser mirrors: `VITE_PUBLIC_*` of the same names. Production builds should not silently show fake example addresses — placeholders are marked for owner review.
