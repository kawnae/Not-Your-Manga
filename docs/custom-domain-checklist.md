# Custom domain checklist

Current production origin: `https://app.notyourmanga.workers.dev`

Do not change these until a custom domain is purchased and DNS is ready. Update **all** items together.

## Cloudflare

- [ ] Worker custom domain or route for the new hostname
- [ ] `APP_URL` Worker var
- [ ] `TURNSTILE_HOSTNAMES` Worker var
- [ ] R2 CORS allowed origins for admin presigned uploads
- [ ] WAF / rate-limit host conditions
- [ ] Uptime monitors

## Application repository

- [ ] `fullstack/wrangler.jsonc` `APP_URL` default (if used)
- [ ] Production preflight expected origin in `production-config.server.ts` (when domain changes)
- [ ] Absolute canonical URLs via `APP_URL`
- [ ] `/robots.txt` sitemap reference
- [ ] `/sitemap.xml` entries
- [ ] CSP `connect-src` / trusted CSRF origins (derived from `APP_URL`)

## Supabase

- [ ] Site URL
- [ ] Redirect URL allow-list (`{APP_URL}/auth/callback`, recovery URLs)
- [ ] Email templates using the new origin

## Google OAuth

- [ ] Authorized JavaScript origins
- [ ] Authorized redirect URIs (Supabase callback remains on Supabase; verify app return URLs)

## Turnstile

- [ ] Widget hostnames in Cloudflare Turnstile dashboard
- [ ] `TURNSTILE_HOSTNAMES` Worker var
- [ ] `VITE_TURNSTILE_SITE_KEY` / `TURNSTILE_SITE_KEY` alignment

## Verification after cutover

1. `npm run preflight:production` with production secrets
2. Email sign-in and OAuth
3. Admin AAL2 access
4. Cover/chapter upload finalize
5. Public reader and media routes
6. `/robots.txt` and `/sitemap.xml`
