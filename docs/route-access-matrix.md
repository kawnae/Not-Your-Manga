# Route access matrix

Route access is resolved centrally from verified Supabase session state. Browser hints, profile metadata, usernames, query strings, and external provider IDs never grant authorization.

## States

| State | Meaning |
| --- | --- |
| Signed out | No verified user session |
| Incomplete profile | Verified user without required username/onboarding completion |
| Complete user | Verified ordinary user with complete profile |
| Complete admin | Verified admin-role record; admin pages additionally require AAL2 |

## Routes

| Category | Routes | Signed out | Incomplete | User | Admin AAL2 |
| --- | --- | --- | --- | --- | --- |
| Public tracker/discovery | `/`, `/browse`, `/search`, `/discover/*`, `/manga/:slug`, `/information`, `/healthz`, `/media/profiles/:id/*` | Allow | Allow | Allow | Allow |
| Guest entry | `/sign-in`, `/sign-up`, `/forgot-password`, `/admin/sign-in` | Allow | Redirect onboarding | Redirect library/admin | Redirect admin |
| Auth transition | `/auth/callback`, `/auth/confirm`, `/auth/mfa`, `/auth/update-password` | Flow-specific | Flow-specific | Flow-specific | Flow-specific |
| Onboarding | `/onboarding/profile` | Redirect sign-in | Allow | Redirect library | Redirect admin |
| Private tracker | `/library`, `/settings`, `/media/profile/*` | Redirect sign-in | Redirect onboarding | Allow | Allow |
| Admin portal | `/admin`, `/admin/comments`, `/admin/users`, `/admin/security` | Redirect admin sign-in | Redirect onboarding | Deny | Allow after AAL2 |

Removed routes—including the hosted reader, manga/chapter media delivery, manga publishing, chapter publishing, and upload admin pages—are not present in the generated route tree. Profile-media routes are a separate user-scoped subsystem.

## Operation gates

| Operation | Server gate | Database enforcement |
| --- | --- | --- |
| Public catalogue read | Optional session | Public RLS select on materialized references |
| Provider search/browse/detail | TanStack server function | Provider called server-side; local overlays batched |
| Trusted manga materialization | Server-only admin Supabase client | Browser roles lack write grants |
| Tracker/list/rating/comment/report mutation | `requireUser()` + `requireCommunityAccess()` | Owner/community-active RLS |
| Profile/settings mutation | Verified user | Owner RLS / trusted auth operation |
| Profile image upload/remove | `requireUser()` + same-origin check | Trusted server DB/R2 access only |
| Admin moderation/user/security | `requireAdmin()` / AAL2 middleware | Admin-role/AAL2 policy or RPC checks |

## Redirect safety and caching

Return paths must be same-origin relative paths and cannot point into auth loops. Invalid/revoked sessions behave as signed out. Private SSR/server-function responses use `private, no-store` with `Vary: Cookie, Authorization`; public provider/catalogue loaders use bounded stale times and never cache per-user overlays as public data.
