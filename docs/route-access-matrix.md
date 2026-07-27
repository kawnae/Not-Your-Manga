# Route access matrix

Authoritative navigation policy for NotYourManga. Route guards improve UX and prevent flashes; **they are not the final security boundary**. Private server operations must call `optionalUser()`, `requireUser()`, or `requireAdmin()` / `requireAdminAal2()` independently.

See also: `fullstack/src/lib/auth/route-access.ts` (pure decisions + inventory) and `fullstack/src/lib/auth/route-access.functions.ts` (server identity loader).

## User states

| State | Meaning |
| --- | --- |
| `signed_out` | No valid Supabase session (includes invalid / expired sessions after safe cookie handling) |
| `incomplete_profile` | Valid user, missing `username` or `display_name` |
| `complete_user` | Valid user, complete profile, no trusted admin role |
| `complete_admin` | Valid user, complete profile, trusted `public.user_roles` admin |

Identity is never derived from `localStorage`, browser-supplied IDs, email, username, OAuth provider, or `user_metadata` roles. Administrator access additionally requires JWT `aal=aal2` (app + database).

## Route categories

| Category | Routes (current inventory) |
| --- | --- |
| Public | `/`, `/manga/$slug/`, `/manga/$slug/chapter/$chapterId` |
| Guest-only | `/sign-in`, `/sign-up`, `/forgot-password` |
| Authentication callback | `/auth/callback` |
| Recovery-session | `/auth/update-password` |
| MFA-transition | `/auth/mfa` |
| Profile-onboarding-only | `/onboarding/profile` |
| Authenticated-user | `/library`, `/settings/security` |
| Admin-entry | `/admin/sign-in` |
| Admin-only | `/admin`, `/admin/manga`, `/admin/chapters`, `/admin/uploads`, `/admin/comments`, `/admin/users` |

Every new leaf route must be added to `ROUTE_ACCESS_INVENTORY` with a category. Keep the inventory synchronized with `fullstack/src/routeTree.gen.ts` (see inventory tests).

## Matrix

| Category | signed_out | incomplete_profile | complete_user | complete_admin |
| --- | --- | --- | --- | --- |
| Public | allow | allow | allow | allow |
| Guest-only | allow | → onboarding | → `/library` | → `/library` |
| Auth callback | process PKCE | → onboarding / MFA / recovery | → safe `next` / MFA | → safe `next` / MFA |
| Recovery-session | → `/forgot-password` | allow\* | allow\* | allow\* |
| MFA-transition | → `/sign-in` | allow | allow | allow |
| Onboarding | → `/sign-in` | allow | → pending or `/library` | → pending or `/library` |
| Authenticated-user | → `/sign-in` (+ safe return) | → onboarding | allow | allow |
| Admin-entry | allow | → onboarding | denied UI | → `/admin` |
| Admin-only | → `/admin/sign-in` (+ safe return) | → onboarding | → denied UI | allow† |

\* Recovery pages also require a verified recent `recovery` AMR claim (server-side). Ordinary sessions are redirected to `/forgot-password`.  
† Admin routes/server functions additionally require AAL2; missing MFA → `/settings/security?enroll=1`, AAL1 with factors → `/auth/mfa`.

Invalid sessions behave as `signed_out`.

## Redirect and return-path rules

- Convention: query param `redirect` (user sign-in / onboarding) and OAuth `next` (callback). Both must pass `safeReturnPath` (built on `safeInternalPath`).
- Reject absolute URLs, protocol-relative URLs, backslashes, encoded protocol-relative paths, control characters, and malformed encodings.
- Blocklist return targets: `/sign-in`, `/sign-up`, `/forgot-password`, `/auth/callback`, `/auth/update-password`, `/auth/mfa`, `/admin/sign-in`, `/onboarding/profile`.
- Do **not** broadly allow arbitrary `/auth/*` destinations through `safeReturnPath`. Use purpose-specific helpers (`safeMfaReturnPath`, recovery callback `purpose=recovery`).
- Signed-out `/library` → `/sign-in?redirect=/library` → after login return to `/library` (or onboarding / MFA first if required).
- Signed-out admin child → `/admin/sign-in?redirect=/admin/...` → after **requireAdmin (AAL2)** succeeds, return to that path.
- Non-admins must not loop between `/admin` and `/admin/sign-in` (`?denied=1` stays on entry).
- Never put tokens in return URLs.

## Decision helpers

| Helper | Used by |
| --- | --- |
| `decideGuestRouteAccess` | `/sign-in`, `/sign-up`, `/forgot-password` |
| `decideRecoveryRouteAccess` | `/auth/update-password` |
| `decideMfaTransitionAccess` | `/auth/mfa` |
| `decideOnboardingAccess` | `/onboarding/profile` |
| `decideAuthenticatedRouteAccess` | `/library`, `/settings/security` |
| `decideAdminEntryAccess` | `/admin/sign-in` |
| `decideAdminRouteAccess` | `/admin` and admin children |
| `decideAuthCallbackDestination` | `/auth/callback` |

Root `beforeLoad` loads `getRouteAccessContext()` once per navigation and shares `{ authenticated, profileComplete, admin, user }` via router context. Child layouts reuse that snapshot.

## Server operation authorization

| Class | Helper | Examples |
| --- | --- | --- |
| Public | none | Published catalogue reads, `/media/covers/$id`, `/media/pages/$id` for ready published assets |
| Optional user | `optionalUser()` | Header personalization via route context |
| Required user | `requireUser()` | Profile update, private library ops |
| Community write | `requireCommunityAccess()` | Comments, reports, ratings/bookmarks/progress writes — denies suspended/banned |
| Required admin | `requireAdmin()` / `requireAdminAal2()` | Admin bootstrap, catalogue mutations, moderation — trusted `user_roles` **and** AAL2 |
| Recovery | `requireRecoverySession()` | Password update after email recovery |

Suspended users may still export/delete their account (privacy rights). Banned users are denied community writes via RLS + app checks; privacy export/deletion remains available. See `docs/community-moderation.md`.

Ownership IDs always come from the validated session. Browser-provided `user_id`, role, AAL, or ownership values are ignored.

## Cache / session

Authenticated HTML and `/_serverFn/**` responses use `private, no-store` with `Vary: Cookie, Authorization`. Do not cache identity-sensitive pages at the CDN edge.
