# Production release runbook

This runbook does not authorize a deployment, remote database mutation, provider agreement, or infrastructure deletion. Those require explicit reviewed operations.

## Release gates

- [ ] Current provider terms have been reviewed for tracker use, caching/storage, artwork, attribution, limits, commercial status, and bulk collection.
- [ ] The adapter is implemented, fixture-tested, documented, and listed in the production approved-provider allow-list.
- [ ] Exact provider/API/image origins are reflected in CSP and privacy copy where required.
- [ ] A current Supabase backup and rollback application version are available.
- [ ] The forward migration and row-count/data-preservation review are approved.
- [ ] No real R2 bucket/object deletion is bundled with the release.

## Required validation

From the repository root:

```bash
npm install
npx supabase db reset
npm run db:types
npm run db:test
npm run db:lint
npm run typecheck
npm run lint
npm test
npm run format:check
npm run build
npm run deploy:dry-run
npm run preflight:production
npm run release:check
```

All must pass. The provider preflight requires `CATALOGUE_PROVIDER=myanimelist` and a server-only `MAL_CLIENT_ID`.

## Configuration

Public build-time values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_TURNSTILE_SITE_KEY`
- optional canonical `VITE_APP_URL`

Server/Worker-only values:

- `APP_URL`
- `SUPABASE_SECRET_KEY`
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `TURNSTILE_HOSTNAMES`
- `CSP_MODE=enforce`
- `CATALOGUE_PROVIDER=myanimelist`
- `MAL_CLIENT_ID`

Never prefix MAL configuration or secrets with `VITE_`. The native `PROFILE_MEDIA_BUCKET` binding is declared in `wrangler.jsonc`; it requires no R2 access-key secrets.

## Database rollout

1. Verify the target migration history and take a restorable backup.
2. Apply `20260810090000_tracker_expansion.sql` and `20260810090500_profile_media_expansion.sql` while the legacy Worker remains deployed.
3. Validate expansion row counts, migrated progress/lifetime totals, constraints, and legacy-app reads/writes. Do not run a command that automatically applies every pending migration if cutover is not authorised.
4. In the cutover window, apply `20260810091000_tracker_application_cutover.sql`. It captures final legacy writes and intentionally makes the legacy Worker incompatible.
5. Deploy the tracker Worker immediately, then validate internal manga UUIDs, five-status entries, ratings, comments/legacy labels, reports, sanctions, MAL discovery, and profile media.
6. After the acceptance window, apply `20260810092000_reader_cleanup.sql` to remove disabled legacy tables.
7. Inventory old R2 prefixes separately. Their deletion is not part of these migrations or the Worker release.

Do not fuzzy-match legacy manga to provider records during SQL rollout. Reconciliation is a later deliberate process.

## Application rollout

1. Build with reviewed public values.
2. Run secret scan and Wrangler dry-run.
3. Deploy through the approved Cloudflare process.
4. Run [production-smoke-test.md](./production-smoke-test.md).
5. Watch Worker, Supabase, provider, auth, tracker, and moderation error signals.

## Rollback

Before Stage 2, roll back the Worker normally because Stage 1 is additive. After Stage 2, the legacy Worker is no longer schema-compatible; rollback requires restoring the verified backup and matching legacy Worker in a controlled recovery process. Do not improvise reverse SQL. Preserve legacy R2 objects until the release is formally accepted.
