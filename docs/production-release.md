# Production release runbook

Repository validation and production deployment are separate. Passing local checks does **not** mean the site is live.

Current Worker: `app`  
Current origin: `https://app.notyourmanga.workers.dev`

## 1. Pre-release checklist

- [ ] Clean working tree on the reviewed commit
- [ ] GitHub Actions CI green
- [ ] `npm run release:check` passes locally
- [ ] `npx supabase db reset` + `npm run db:test` pass locally
- [ ] `npm run db:types` committed and current
- [ ] `npm run preflight:production` passes with production env (no secret values printed)
- [ ] `npm audit --omit=dev` reviewed
- [ ] Hosted database backup completed — see [production-backup-restore.md](./production-backup-restore.md)
- [ ] Remote migration state recorded (`npx supabase migration list --linked`)
- [ ] Supabase dashboard: Site URL, redirect allow-list, Google provider
- [ ] Turnstile hostnames include `app.notyourmanga.workers.dev`
- [ ] R2 CORS and lifecycle reviewed
- [ ] Administrator account exists with verified TOTP (AAL2)

## 2. Migration order (forward-only)

Migrations are immutable. Never rewrite pushed history.

Pending cleanup migration:

`20260727080000_remove_legal_privacy_subsystem.sql`

This **drops** Task 14 legal/privacy tables and functions. The deployed Worker must **no longer depend** on those objects before applying it remotely.

Recommended sequence:

1. Inspect `npx supabase migration list --linked`
2. Deploy the Worker build that removed legal/privacy UI and server functions
3. Apply pending migrations that the Worker requires (if any)
4. Apply `20260727080000_remove_legal_privacy_subsystem.sql` only after the new Worker is live
5. Re-run remote pgTAP tests if configured

Do not blindly `db push` without confirming compatibility between the currently deployed Worker and pending SQL.

## 3. Repository validation (local)

```bash
npm run release:check
npx supabase db reset
npx supabase db lint
npm run db:test
npm run db:types
git diff --exit-code -- fullstack/src/types/database.generated.ts
```

From `fullstack/`:

```bash
npm run cf:types
npm run r2:check
npx wrangler deploy --dry-run
```

## 4. Production build

Supply build-time public variables through the environment (never commit real values):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_TURNSTILE_SITE_KEY`
- `APP_URL=https://app.notyourmanga.workers.dev`

```bash
npm run build
```

Confirm `.output/public` contains **no** `.map` files and passes the build secret scan (`npm run test` with `REQUIRE_BUILD_OUTPUT=1`).

## 5. Worker deployment (manual)

```bash
cd fullstack
npx wrangler deploy
```

Ensure Worker secrets and vars are set:

| Name | Kind |
| --- | --- |
| `APP_URL` | var |
| `CSP_MODE=enforce` | var |
| `R2_ACCOUNT_ID` | var |
| `R2_BUCKET_NAME=not-your-manga-media` | var |
| `TURNSTILE_SITE_KEY` | var |
| `TURNSTILE_HOSTNAMES` | var |
| `SUPABASE_SECRET_KEY` | secret |
| `R2_ACCESS_KEY_ID` | secret |
| `R2_SECRET_ACCESS_KEY` | secret |
| `TURNSTILE_SECRET_KEY` | secret |
| `MEDIA_BUCKET` | R2 binding |

## 6. Remote migration application (manual)

```bash
npx supabase db push --linked
```

Review the plan before confirming. Never push from CI.

## 7. Post-deployment smoke tests

Execute [production-smoke-test.md](./production-smoke-test.md) against production with disposable accounts where destructive actions are required.

## 8. Observation period

For at least 30–60 minutes after deploy:

- Watch Cloudflare Worker error rates
- Watch Supabase Auth and database logs
- Spot-check `/healthz`, homepage, reader, and admin uploads
- Confirm CSP reports show no legitimate blocked assets

## 9. Launch approval

Launch approval requires:

1. Smoke tests complete
2. No critical errors in logs
3. Security and Performance Advisors reviewed
4. Operator sign-off

## Rollback

### Worker rollback

```bash
cd fullstack
npx wrangler deployments list
npx wrangler rollback <DEPLOYMENT_ID>
```

Record the previous deployment id before every production deploy.

### Environment rollback

Restore prior Worker vars/secrets from secure operator notes if a bad configuration was introduced.

### Database rollback

- Prefer **forward-fix** migrations over destructive down migrations
- Rolling the Worker back after a destructive SQL migration (such as `20260727080000`) may fail if the old Worker still expects removed tables
- Decide per incident:
  - **App rollback** when SQL unchanged and Worker regression is isolated
  - **Forward-fix** when SQL already advanced

### R2 safety

Do not bulk-delete bucket objects during rollback unless orphaned objects are confirmed. Database restore alone does not restore bytes.

### Emergency secret rotation

Follow [production-backup-restore.md](./production-backup-restore.md#secrets-rotation-order).

### Incident documentation

Record timeline, deployment id, migration versions, request ids, and user impact. Update [data-breach-response.md](./data-breach-response.md) if personal data was involved.
