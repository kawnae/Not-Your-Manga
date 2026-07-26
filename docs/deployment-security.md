# Deployment security (Task 13)

## Production Worker

| Setting | Expected |
| --- | --- |
| Worker name | `app` |
| URL | `https://app.notyourmanga.workers.dev` |
| `preview_urls` | `false` |
| `workers_dev` | `true` (intentional until custom domain) |
| `keep_vars` | `true` |
| `MEDIA_BUCKET` | `not-your-manga-media` (private) |
| Compatibility date | match `wrangler.jsonc` (not future-dated) |

### Public / config vars

- `APP_URL`
- `R2_ACCOUNT_ID`
- `R2_BUCKET_NAME`
- `CSP_MODE`
- `TURNSTILE_SITE_KEY`
- `TURNSTILE_HOSTNAMES`
- Build-time `VITE_SUPABASE_*` and `VITE_TURNSTILE_SITE_KEY`

### Secrets only (`wrangler secret put`)

- `SUPABASE_SECRET_KEY`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `TURNSTILE_SECRET_KEY`

Never use a `VITE_` prefix for secrets. Never commit `.env.production` or `.env.local`.

## Obsolete Worker cleanup (manual)

An older Worker may still exist as `kawnae-not-your-manga-fullstack`.

1. Cloudflare Dashboard → Workers & Pages → list Workers
2. Confirm whether `kawnae-not-your-manga-fullstack` exists
3. Open its metrics / routes and confirm it is **not** serving required traffic
4. Confirm `app` / `https://app.notyourmanga.workers.dev` is the only production surface
5. Delete or disable the obsolete Worker
6. Confirm no old `*.workers.dev` URL remains active for the outdated deployment

Do not delete Workers from agent automation.

## CSP rollout

### Stage A — report-only

1. Set `CSP_MODE=report-only`
2. Ensure `VITE_SUPABASE_URL` is available to the Worker so `connect-src` includes the Supabase origin
3. Build and deploy
4. Smoke-test: home, catalogue, reader, Google OAuth, email auth, MFA, recovery, Turnstile, R2 uploads, admin
5. Inspect DevTools console for CSP violations; fix legitimate ones

### Stage B — enforce

1. Set `CSP_MODE=enforce`
2. Rebuild and deploy
3. Repeat the full smoke test
4. Confirm no blank pages, blocked hydration, or failed uploads

Do not leave report-only permanently.

## Recommended Cloudflare WAF / rate limits (manual)

Create carefully — avoid blocking ordinary `/_serverFn/**` traffic or R2 finalize:

- Rate-limit unauthenticated POSTs to auth-related paths if exposed as HTTP routes
- Bot Fight / Super Bot Fight Mode as account policy allows
- Do **not** rate-limit media GET for ready public images aggressively

## Source maps

Production builds disable public source maps. Do not upload `.map` files to a public bucket.

## Dependency policy

- Run `npm audit --omit=dev` and `npm audit` before releases
- Do not run `npm audit fix --force`
- Do not SemVer-major upgrade frameworks without review
- Keep `package-lock.json` committed
- Keep the pinned Supabase CLI

## Paid Supabase limitation

Leaked-password protection may remain unavailable on the current plan. Document as known residual risk; do not claim it is enabled.
