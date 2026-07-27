# Security hardening (Task 13)

Browser, application, and Cloudflare Worker hardening for NotYourManga.

## Threat model (summary)

| Threat | Control |
| --- | --- |
| XSS | React text rendering; no untrusted HTML; CSP script nonces; unsafe URL rejection |
| Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options: DENY` |
| Auth abuse | Turnstile on public auth + in-process rate limit (secondary) + Supabase limits |
| CSRF | TanStack Start CSRF middleware; Origin pinned to `APP_URL` (+ localhost in dev) |
| Cache leakage | Private `no-store` for auth/SSR/serverFns; public immutable ready media only |
| Secret leakage | No `VITE_` secrets; import protection; build-output secret scan |
| Open redirects | `safeInternalPath` / `safeReturnPath` |
| Embedding / isolation | COOP `same-origin-allow-popups` (OAuth + Turnstile compatible) |

## Security headers

Central modules:

- `fullstack/src/lib/security/security-headers.server.ts`
- `fullstack/src/lib/security/csp.server.ts`
- `fullstack/src/lib/security/security-config.server.ts`

Applied via `start.ts` request middleware (documents + server functions) and media route helpers.

Headers include CSP (report-only or enforce), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Frame-Options`, `X-Permitted-Cross-Domain-Policies`, and production HTTPS `Strict-Transport-Security`.

`Cross-Origin-Embedder-Policy` is **not** set (OAuth / Turnstile compatibility).

## CSP

`CSP_MODE=report-only|enforce` (invalid values throw; missing defaults to report-only).

Production script policy:

- `'self'` + per-request nonce + `'strict-dynamic'`
- Turnstile script origin allowed
- **No** `unsafe-eval`
- **No** `unsafe-inline` for scripts

Style policy documents `'unsafe-inline'` for React inline styles / chart CSS vars, plus Google Fonts CSS origin.

Development uses a separate weaker policy (Vite HMR needs `unsafe-eval`). That branch is **opt-in only** via Vite `import.meta.env.DEV`, `NODE_ENV=development`, or a localhost `APP_URL`. Missing `NODE_ENV` on Cloudflare Workers must never select it — uncertain environments fail closed to the production CSP.

### Nonce wiring note

TanStack Start accepts `RequestOptions.context.nonce` but does not assign it to `router.options.ssr.nonce`. This app:

1. Generates a request nonce in middleware
2. Stores it in AsyncLocalStorage
3. Registers a bridge for `getRouter()` to set `ssr.nonce`
4. Emits the same nonce in the CSP header

Do not invent a CSP nonce that is not attached to scripts.

## Turnstile

See `docs/turnstile-setup.md`. Protects sign-in, admin sign-in, sign-up, forgot-password, and confirmation resend. Not required for MFA verify, recovery password update, logout, admin catalogue/media, or ordinary authenticated comment/report actions.

## Community moderation (Task 15)

- Public comments are plain text only; XSS payloads stay inert strings.
- Hidden/removed comments are never returned on public list endpoints.
- Moderation mutations require `requireAdminAal2()` and append-only `moderation_actions`.
- Suspensions/bans are enforced in RLS helpers and `requireCommunityAccess()` — not via `user_metadata`.
- Auth `ban_duration` is secondary; product source of truth is `user_moderation_status`.
- Safe logger records moderation action types only (no bodies, notes, or reporter identities).

See `docs/community-moderation.md` and `docs/moderation-runbook.md`.

## Rate limiting

`assertAuthRateLimit` remains an **in-process Map**. Isolates do not share state. Sets `Retry-After` when limited. Primary bot control is Turnstile + Supabase Auth limits + recommended Cloudflare WAF rules (manual).

## Logging

`fullstack/src/lib/security/logger.server.ts` — structured JSON with redaction for cookies, tokens, emails, signed URLs, and secrets.

Request IDs: Cloudflare Ray ID when present, else UUID. Returned as `X-Request-Id` and optionally shown on generic error pages (never with stack traces).

## Cache categories

| Category | Policy |
| --- | --- |
| Auth / settings / library / admin HTML | `private, no-store` + `Vary: Cookie, Authorization` |
| Server functions | same |
| Public ready media | `public, max-age=31536000, immutable` + ETag |
| Admin media preview | `private, no-store` |
| Hashed `/assets/*` | default immutable hashing |

## Source maps

Vite/Nitro builds set `sourcemap: false` / `sourceMap: false`. Do not publish `.map` files to `.output/public`.

## Intentional limitations

- Not distributed rate limiting
- Supabase leaked-password protection remains a paid-plan dashboard feature
- No custom domain assumed
- No independent penetration test claimed
- No public CSP report endpoint (browser console validation for report-only)
