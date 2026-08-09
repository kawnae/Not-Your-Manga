# Cloudflare Turnstile setup (Task 13)

Manual steps only. Agents must not create widgets or write secrets.

## A. Create a Turnstile widget

1. Cloudflare Dashboard → Turnstile → Add widget
2. Mode: **Managed** (default)
3. Hostnames:
   - `app.notyourmanga.workers.dev`
   - Optionally `localhost` and `127.0.0.1` for local testing on the **same** widget only if you validate hostname per deployment
4. Copy the **site key** (public)
5. Copy the **secret key** once (server-only)

Do not paste either key into chat.

## B. Local development

In `fullstack/.env.local` (gitignored):

```bash
# Option 1 — Local offline bypass (recommended for UI work)
TURNSTILE_USE_TEST_KEYS=1
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_HOSTNAMES=localhost,127.0.0.1
CSP_MODE=report-only

# Option 2 — Real widget secret for local hostname
# VITE_TURNSTILE_SITE_KEY=<site-key>
# TURNSTILE_SECRET_KEY=<secret>
# TURNSTILE_HOSTNAMES=localhost,127.0.0.1
```

With Option 1, the auth forms skip the Cloudflare widget and use an offline
bypass token. Server verification accepts that token only when
`TURNSTILE_USE_TEST_KEYS=1` and the runtime is development.

Restart `npm run dev` after changing these values — Vite inlines
`VITE_TURNSTILE_SITE_KEY` at startup.

If the Cloudflare widget still appears on localhost, your shell may be
exporting the production key (which overrides `.env` files). Check with:

```bash
printenv VITE_TURNSTILE_SITE_KEY
```

If it prints a real `0x…` key, clear it and restart:

```bash
unset VITE_TURNSTILE_SITE_KEY
npm run dev
```

In development, `vite.config.ts` also forces `fullstack/.env.local` over
inherited shell exports so this is less likely to recur.

Do **not** use the production site key (`wrangler.jsonc`) on localhost; it
only allows `app.notyourmanga.workers.dev` and fails with Turnstile error
`110200` (domain not authorized).

Test keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/

Never set `TURNSTILE_USE_TEST_KEYS=1` in production.

## C. Production Worker configuration

Non-secret vars (`fullstack/wrangler.jsonc` or dashboard):

- `TURNSTILE_SITE_KEY` = site key
- `TURNSTILE_HOSTNAMES` = `app.notyourmanga.workers.dev`
- `CSP_MODE` = `report-only` then later `enforce`
- Build-time public: `VITE_TURNSTILE_SITE_KEY` (same site key) so the browser bundle can render the widget

Secret:

```bash
cd fullstack
npx wrangler secret put TURNSTILE_SECRET_KEY
```

Verify secret **names** without printing values:

```bash
npx wrangler secret list
```

Regenerate types:

```bash
npm run cf:types
```

## D. Protected actions

| UI | Action name |
| --- | --- |
| `/sign-in` | `user_sign_in` |
| `/admin/sign-in` | `admin_sign_in` |
| `/sign-up` | `sign_up` |
| Confirmation resend | `resend_confirmation` |
| `/forgot-password` | `forgot_password` |

Server verification requires `success`, matching `action`, and an allowed `hostname`. Tokens are single-use; the widget resets after each attempt.

## E. Not protected (by design)

- Recovery password update (recovery AMR gated)
- MFA challenge/verify
- Logout
- Admin moderation, user-management, and security mutations (AAL2 + CSRF)

## F. CSP origins

Allow only:

- Script/frame/connect: `https://challenges.cloudflare.com`
