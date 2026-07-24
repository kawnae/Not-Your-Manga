# Route access matrix

Authoritative navigation policy for NotYourManga. Route guards improve UX and prevent flashes; **they are not the final security boundary**. Private server operations must call `optionalUser()`, `requireUser()`, or `requireAdmin()` independently.

See also: `fullstack/src/lib/auth/route-access.ts` (pure decisions + inventory) and `fullstack/src/lib/auth/route-access.functions.ts` (server identity loader).

## User states

| State | Meaning |
| --- | --- |
| `signed_out` | No valid Supabase session (includes invalid / expired sessions after safe cookie handling) |
| `incomplete_profile` | Valid user, missing `username` or `display_name` |
| `complete_user` | Valid user, complete profile, no trusted admin role |
| `complete_admin` | Valid user, complete profile, trusted `public.user_roles` admin |

Identity is never derived from `localStorage`, browser-supplied IDs, email, username, OAuth provider, or `user_metadata` roles.

## Route categories

| Category | Routes (current inventory) |
| --- | --- |
| Public | `/`, `/manga/$slug/`, `/manga/$slug/chapter/$chapterId` |
| Guest-only | `/sign-in`, `/sign-up` |
| Authentication callback | `/auth/callback` |
| Profile-onboarding-only | `/onboarding/profile` |
| Authenticated-user | `/library` |
| Admin-entry | `/admin/sign-in` |
| Admin-only | `/admin`, `/admin/manga`, `/admin/chapters`, `/admin/uploads`, `/admin/comments`, `/admin/users` |

Every new leaf route must be added to `ROUTE_ACCESS_INVENTORY` with a category. Keep the inventory synchronized with `fullstack/src/routeTree.gen.ts` (see inventory tests).

## Matrix

| Category | signed_out | incomplete_profile | complete_user | complete_admin |
| --- | --- | --- | --- | --- |
| Public | allow | allow | allow | allow |
| Guest-only | allow | → onboarding | → `/library` | → `/library` |
| Auth callback | process PKCE | → onboarding (+ safe `redirect`) | → safe `next` | → safe `next` |
| Onboarding | → `/sign-in` | allow | → pending or `/library` | → pending or `/library` |
| Authenticated-user | → `/sign-in` (+ safe return) | → onboarding | allow | allow |
| Admin-entry | allow | → onboarding | denied UI | → `/admin` |
| Admin-only | → `/admin/sign-in` (+ safe return) | → onboarding | → denied UI | allow |

Invalid sessions behave as `signed_out`.

## Redirect and return-path rules

- Convention: query param `redirect` (user sign-in / onboarding) and OAuth `next` (callback). Both must pass `safeReturnPath` (built on `safeInternalPath`).
- Reject absolute URLs, protocol-relative URLs, backslashes, encoded protocol-relative paths, control characters, and malformed encodings.
- Blocklist return targets: `/sign-in`, `/sign-up`, `/auth/callback`, `/admin/sign-in`, `/onboarding/profile`.
- Signed-out `/library` → `/sign-in?redirect=/library` → after login return to `/library` (or onboarding first if incomplete).
- Signed-out admin child → `/admin/sign-in?redirect=/admin/...` → after **requireAdmin** succeeds, return to that path.
- Non-admins must not loop between `/admin` and `/admin/sign-in` (`?denied=1` stays on entry).
- Never put tokens in return URLs.

## Decision helpers

| Helper | Used by |
| --- | --- |
| `decideGuestRouteAccess` | `/sign-in`, `/sign-up` |
| `decideOnboardingAccess` | `/onboarding/profile` |
| `decideAuthenticatedRouteAccess` | `/library` (and future private user routes) |
| `decideAdminEntryAccess` | `/admin/sign-in` |
| `decideAdminRouteAccess` | `/admin` and admin children |
| `decideAuthCallbackDestination` | `/auth/callback` |

Root `beforeLoad` loads `getRouteAccessContext()` once per navigation and shares `{ authenticated, profileComplete, admin, user }` via router context. Child layouts reuse that snapshot.

## Server operation authorization

| Class | Helper | Examples |
| --- | --- | --- |
| Public | none | Manga discovery fixtures, static assets |
| Optional user | `optionalUser()` | Header personalization via route context |
| Required user | `requireUser()` | Profile update, private library ops |
| Required admin | `requireAdmin()` | Admin bootstrap; future privileged mutations |

Ownership IDs always come from the validated session. Browser-provided `user_id`, role, or ownership values are ignored. Fixture-only admin UI interactions may stay local until later tasks.

## Cache / session

Preserve Task 4 protections: authenticated HTML, `/library`, `/admin/**`, `/auth/callback`, and server functions remain `private, no-store` with `Vary: Cookie, Authorization`. Public hashed assets stay cacheable. Identity is never stored in a global singleton across requests.

## Categorizing a new route

1. Add the file under `fullstack/src/routes/`.
2. Assign exactly one access category in `ROUTE_ACCESS_INVENTORY`.
3. Wire the matching `decide*` helper in a layout or route `beforeLoad`.
4. If the route is private, add/confirm Nitro `private, no-store` route rules when it renders identity-specific HTML.
5. Extend matrix tests in `route-access.test.ts`.
6. Update this document’s inventory table.
