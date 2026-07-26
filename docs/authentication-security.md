# Authentication security (Task 10)

This document covers authentication flows, abuse-protection limits, Google identity behaviour, and hosted Supabase dashboard checks.

## Flows covered

| Flow | Entry | Notes |
| --- | --- | --- |
| Email/password signup | `/sign-up` | Confirmation email via `/auth/callback`; resend available |
| Email or username login | `/sign-in`, `/admin/sign-in` | Username resolved server-side; generic errors |
| Google OAuth | PKCE → `/auth/callback` | Profile onboarding when incomplete |
| Password recovery | `/forgot-password` → email → `/auth/callback?purpose=recovery` → `/auth/update-password` | Recovery AMR required; global sign-out after change |
| MFA challenge | `/auth/mfa` | After password/OAuth when AAL1→AAL2 |
| MFA enrollment | `/settings/security` | Required for administrators |
| Logout | User menu / admin shell | Explicit **local** scope |
| Sign out all devices | `/settings/security` | Explicit **global** scope |

## Abuse protection / rate limiting

`assertAuthRateLimit` in `fullstack/src/lib/auth/rate-limit.server.ts` is an **in-process Map**:

- Window: 15 minutes, max 20 attempts per `scope:ip:subject`
- Applied to: sign-in, username resolve, sign-up, Google OAuth start, confirmation resend, forgot-password, MFA enroll/challenge/verify/unenroll

**Limitation:** This is **not** production-grade distributed rate limiting on Cloudflare Workers. Isolates do not share memory, and the Map resets on recycle. Treat it as a secondary defence only.

**Primary controls:** Supabase Auth endpoint rate limits (dashboard) and Cloudflare Turnstile on public auth flows (see `docs/turnstile-setup.md`). Do not claim distributed limiting is complete.

When limited, responses may include a `Retry-After` header.

## Google identity behaviour (current project settings)

NotYourManga does **not** implement custom “same email means same user” merging and does **not** use the admin API to link identities.

Expected Supabase behaviour (verify in your project’s Auth settings):

| Scenario | Expected behaviour |
| --- | --- |
| New Google user | New `auth.users` row; profile onboarding if username/display_name missing |
| Existing Google user | Reuses the same user; continues to library/admin as usual |
| Google user with incomplete profile | `/onboarding/profile` |
| Provider cancellation | `/sign-in?error=auth` (no `error_description`) |
| Expired / replayed OAuth callback | Generic failure → `/sign-in?error=auth` |
| Email/password account then Google with same verified email | Depends on Supabase “manual linking” / automatic linking settings — **do not custom-merge**; document project setting |
| Google account then password recovery | Recovery email goes to the account email; recovery AMR gates password update |

**Deferred:** Manual identity linking UI/API. Enable and configure only via Supabase Dashboard when product requirements demand it.

Authorization never uses Google profile metadata, OAuth email domain, or `user_metadata.role`.

## Administrator AAL2

- App: `requireAdmin()` / `requireAdminAal2()` after trusted `user_roles` check
- DB: `public.is_admin_aal2()` on admin RLS policies and catalogue RPCs
- Migration: `supabase/migrations/20260725150000_admin_aal2_enforcement.sql` — **do not auto-push**

## Supabase Dashboard checklist (manual)

Do not paste secrets into chat. Confirm in the hosted project:

1. **Site URL** matches production `APP_URL`
2. **Redirect URLs** include local and production `{APP_URL}/auth/callback`
3. **Email confirmation** enabled for signup
4. **Custom SMTP** configured for production
5. **Confirmation email** template uses the Site URL / callback
6. **Password recovery** email template uses the callback with recovery flow
7. **Security notification** emails enabled where available
8. **Minimum password length** ≥ 8 (app validates 8+)
9. **Secure password change** settings reviewed
10. **TOTP MFA** enabled
11. **MFA challenge/verify** enabled
12. **Auth rate limits** reviewed for signup/signin/recovery/MFA
13. **Google OAuth** authorized JavaScript origins
14. **Google OAuth** callback URL (Supabase provider callback, not the app URL alone)
15. **Auth audit logs** monitored after rollout

### Paid-plan production hardening (deferred on Free)

**Leaked-password protection** (Have I Been Pwned integration in Supabase Auth) is a **paid-plan** Auth feature. Do not attempt to enable it while the hosted project is on the Supabase Free plan. Enable it after upgrading, before or during production hardening — it is not required to clear the current Security Advisor function warnings.

## Remote migration steps (manual)

1. Review `20260725150000_admin_aal2_enforcement.sql` (MFA/AAL2) — push only after admins can enroll MFA
2. Review `20260726010000_profiles_function_security.sql` (locked `search_path` + `handle_new_user` EXECUTE revocation)
3. Review `20260726020000_rls_performance_advisor.sql` (RLS initplan + permissive-policy consolidation; auth semantics unchanged)
4. `npx supabase db push` (or approved CI) only after review — never auto-pushed by agents
5. Re-run Security Advisor and Performance Advisor
6. Spot-check email signup, Google signup, and profile onboarding
7. Spot-check admin catalogue mutations at AAL1 (deny) and AAL2 (allow) after the AAL2 migration is live
8. Spot-check anon published reads vs draft denial, own-profile updates, and comment moderation
