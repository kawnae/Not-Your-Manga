# Cloudflare R2 media setup (Task 12)

Manual steps only. Agents must not create remote buckets, tokens, or deploy.

## A. Create the R2 bucket

1. Cloudflare Dashboard → R2 → Create bucket
2. Name: `not-your-manga-media`
3. Leave the bucket **private** (no public access)

## B. Create a bucket-scoped API token

1. R2 → Manage R2 API Tokens → Create API token
2. Permissions: **Object Read & Write** on `not-your-manga-media` only
3. Copy **Access Key ID** and **Secret Access Key** once
4. Do not paste secrets into chat or commit them

## C. Worker non-secret vars (`fullstack/wrangler.jsonc`)

Set:

- `APP_URL` = `https://app.notyourmanga.workers.dev` (or custom domain later)
- `R2_ACCOUNT_ID` = your Cloudflare account id
- `R2_BUCKET_NAME` = `not-your-manga-media`

Binding already declared:

```jsonc
"r2_buckets": [{ "binding": "MEDIA_BUCKET", "bucket_name": "not-your-manga-media" }]
```

## D. Worker secrets

From `fullstack/`:

```bash
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
npx wrangler secret put SUPABASE_SECRET_KEY
```

Local `.env.local` may mirror the same names for `vite dev` (S3 API fallback). Never use `VITE_` prefixes for R2 secrets.

## E. CORS (exact policy — apply manually in R2 bucket settings)

Allowed origins:

- `https://app.notyourmanga.workers.dev`
- `http://localhost:8080`

Allowed methods:

- `PUT`
- `HEAD`

Allowed headers:

- `Content-Type`

Expose headers:

- `ETag`

Max age: `86400`

Do **not** use `*` for origins or headers.

Add future custom domains before switching `APP_URL`.

## F. Staging lifecycle rule (manual)

Create a lifecycle rule that deletes objects under prefix `staging/` after **1 day**.

## G. Build / typecheck Worker config

`wrangler.jsonc` includes `compatibility_date` (required for `wrangler types`).

```bash
cd fullstack
npm run cf:types
npm run r2:check   # requires local env names set; does not print secret values
npm run build
```

## H. Deploy (manual)

```bash
cd fullstack
npx wrangler deploy
```

Verify secrets exist with `npx wrangler secret list` (names only).

## I. Supabase remote migrations (manual, ordered)

Review then push when ready (never auto):

1. `20260725150000_admin_aal2_enforcement.sql` (if not already)
2. `20260726010000_profiles_function_security.sql`
3. `20260726020000_rls_performance_advisor.sql`
4. `20260726030000_media_upload_rpcs.sql`
5. `20260726040000_finalize_optional_checksum.sql`

```bash
npx supabase db push
npm run db:types
```

Also see `docs/security-hardening.md`, `docs/turnstile-setup.md`, and `docs/deployment-security.md` for Task 13 browser/Worker hardening.
## J. Functional checks

AAL1 admin upload denied → MFA → AAL2 cover upload → publish manga → public cover → replace cover → page batch → reorder → reader → library empty/real → notifications empty → no R2 secrets/object keys in browser responses.
