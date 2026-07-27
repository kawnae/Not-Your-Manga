# Production monitoring plan

NotYourManga uses Cloudflare Workers, Supabase, and private R2. Monitor availability and errors without exposing secrets in logs or public endpoints.

## Worker availability

- **Health check:** `GET https://app.notyourmanga.workers.dev/healthz`
  - Expect `200` with `{"status":"ok"}`
  - Response includes `Cache-Control: no-store` and `X-Request-Id`
  - Does not perform database or R2 operations
- **Homepage:** `GET /` should return SSR HTML for the catalogue
- **Cloudflare dashboard:** Worker errors, CPU time, request volume, 5xx rates

## Application logs

Use the existing redacted structured logger (`fullstack/src/lib/security/logger.server.ts`).

Monitor for:

- Authentication failures (without logging passwords, tokens, or cookies)
- Turnstile verification failures
- R2 upload/finalize failures (counts and safe identifiers only — never object keys in public logs)
- Moderation actions (admin user id + action type via audit log)
- Unexpected 500 responses (generic user-facing errors only)

Do not add a third-party monitoring SDK unless explicitly approved.

## Supabase

- **Auth logs:** failed sign-in, OAuth errors, MFA challenges
- **Database logs:** connection errors, slow queries, RLS denials
- **Security Advisor:** review after every migration push
- **Performance Advisor:** review after RLS or policy changes

## R2

- Upload intent/finalize error rates in application logs
- 4xx/5xx from `/media/covers/*` and `/media/pages/*`
- CORS failures during admin presigned PUT uploads

## Authentication and abuse

- Turnstile challenge failures on `/sign-in`, `/sign-up`, forgot password
- Supabase Auth rate limiting (primary distributed control)
- Cloudflare WAF / rate-limit rules — see [cloudflare-rate-limiting.md](./cloudflare-rate-limiting.md)

## Residual limitation

`assertAuthRateLimit` in `fullstack/src/lib/auth/rate-limit.server.ts` uses an in-process `Map`. Worker isolates do not share this state. Treat it as a per-isolate safety net only.

## Alerting suggestions

Configure external uptime checks (manual or third-party) for:

1. `/healthz`
2. `/` homepage
3. A published manga detail page
4. `/robots.txt` and `/sitemap.xml` after launch

Record incident notes and request IDs from `X-Request-Id` when investigating user reports.
