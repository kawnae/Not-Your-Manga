# Cloudflare rate limiting checklist

`assertAuthRateLimit` is **not** distributed across Worker isolates. Production protection relies on:

1. Cloudflare Turnstile on public authentication
2. Supabase Auth endpoint rate limits
3. Cloudflare edge WAF / rate limiting rules (manual configuration)

Configure rules in the Cloudflare dashboard. Do not block legitimate flows listed below.

## Suggested rules

| Endpoint / flow | Guidance |
| --- | --- |
| `POST` sign-in server function | Limit by IP; allow burst for shared networks |
| `POST` sign-up server function | Stricter per-IP limit |
| Forgot password | Low per-IP and per-email threshold |
| Confirmation resend | Low per-IP threshold |
| Google OAuth start | Moderate per-IP limit |
| `/admin/sign-in` | Stricter than public sign-in |

## Do not broadly block

- `/_serverFn/**` — required for TanStack Start server functions
- `/auth/callback` — OAuth and email confirmation callbacks
- `/auth/mfa` — MFA challenge transitions
- Admin R2 finalize operations — batched uploads may issue multiple requests
- `GET /media/covers/*` and `GET /media/pages/*` — public reader traffic

## Verification

After enabling a rule:

1. Sign in and sign out successfully
2. Complete MFA enrollment and challenge
3. Upload and finalize a cover and chapter page as admin
4. Read a published chapter through the public reader

## Known residual limitation

Per-isolate in-memory rate limiting remains a best-effort guard. Document incidents where edge rules were insufficient and consider Durable Objects or another distributed store only as a future enhancement — not part of the current launch scope.
