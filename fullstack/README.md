# NotYourManga full-stack app

The React/TanStack Start application for NotYourManga, a minimal manga tracking and discovery product. The UI, server functions, SSR, and Cloudflare Worker runtime live in this package.

## Stack

- React 19 and TypeScript
- TanStack Start, Router, and Query
- Vite 8 and Nitro (Cloudflare Workers preset)
- Tailwind CSS v4 and shadcn/ui
- Supabase PostgreSQL/Auth with SSR cookies and RLS
- Zod validation
- Cloudflare Turnstile
- Cloudflare R2 for profile avatars and profile covers

## Request/data flow

```text
Browser UI
  → typed TanStack server function
    → provider-neutral catalogue adapter for transient discovery
    → Supabase SSR/admin client for local overlays and trusted materialization
```

The provider boundary is in `src/features/catalogue-provider/`. Raw provider responses must be validated and normalized there. Routes and components consume only application catalogue types from `src/features/catalogue/`.

Locally owned data uses Supabase:

- `manga`: lightweight materialized provider references with internal UUIDs
- `library_entries`: five statuses and manual chapter/volume progress
- `tracking_statistics`: permanent lifetime chapter totals
- `ratings`: private NotYourManga 1–5 ratings
- `comments`, `comment_reports`, moderation tables: community and enforcement data

No reader, hosted pages, manga publishing workflow, or manga-media upload subsystem remains. R2 is used only for profile avatars and profile covers.

## Local development

From the repository root:

```bash
npm install
cp fullstack/.env.example fullstack/.env.local
npx supabase start
npx supabase db reset
npm run dev
```

Required local values are documented in `.env.example`. Never prefix a server credential with `VITE_`.

## Routes

| Route                                      | Access          | Purpose                                           |
| ------------------------------------------ | --------------- | ------------------------------------------------- |
| `/`                                        | Public          | Provider-backed discovery/home                    |
| `/browse`                                  | Public          | Browse catalogue metadata                         |
| `/search`                                  | Public          | Search/filter provider metadata                   |
| `/discover/this-week`                      | Public redirect | Current discovery candidate                       |
| `/discover/random`                         | Public redirect | Random discovery candidate                        |
| `/manga/:slug`                             | Public          | Metadata, local stats, tracker controls, comments |
| `/information`                             | Public          | About, how it works, FAQ, terms, privacy          |
| `/sign-in`, `/sign-up`, `/forgot-password` | Guest           | Authentication                                    |
| `/auth/*`                                  | Auth transition | Callback, recovery, MFA transitions               |
| `/onboarding/profile`                      | Authenticated   | Complete username/profile                         |
| `/library`                                 | Authenticated   | Overview, list, activity, comments                |
| `/settings`                                | Authenticated   | Profile and security tabs                         |
| `/admin`                                   | Admin AAL2      | Moderation/security overview                      |
| `/admin/comments`                          | Admin AAL2      | Comment/report moderation                         |
| `/admin/users`                             | Admin AAL2      | Suspensions, bans, reinstatement                  |
| `/admin/security`                          | Admin AAL2      | Admin security and MFA                            |
| `/healthz`                                 | Public          | Liveness only                                     |
| `/media/profiles/:userId/{avatar,cover}`   | Public          | Current profile image bytes                       |
| `/media/profile/{avatar,cover}`            | Authenticated   | Upload/remove own profile image                   |

`src/routeTree.gen.ts` is generated; do not edit it manually.

## Product behavior

- Catalogue discovery goes through a server-only, normalized provider interface.
- MyAnimeList provider operations fail with structured safe errors; legacy materialized rows remain a temporary local fallback only when no provider is configured.
- A manga is materialized only when locally relevant. There is no bulk catalogue mirror.
- Users can add/remove titles, choose Reading, Completed, On-Hold, Plan to Read, or Dropped, and manually track chapters/volumes.
- Status/progress mutations are pessimistic and invalidate relevant TanStack Query keys after success.
- Local ratings and public aggregates remain separate from provider scores.
- Comments are manga-level; migrated chapter comments keep a subtle legacy chapter label.
- Account auth, Google OAuth, TOTP MFA, CSRF, Turnstile, bans/suspensions, reports, and audit logging remain in place.
- Admins no longer create manga/chapters or upload content.

## Scripts

| Command                        | Purpose                              |
| ------------------------------ | ------------------------------------ |
| `npm run dev`                  | Local dev server                     |
| `npm run typecheck`            | TypeScript                           |
| `npm run lint`                 | ESLint                               |
| `npm test`                     | Node unit/static contract tests      |
| `npm run format:check`         | Prettier check                       |
| `npm run build`                | Production build                     |
| `npm run build:dev`            | Development-mode build               |
| `npm run cf:types`             | Regenerate Worker environment types  |
| `npm run deploy:dry-run`       | Wrangler dry run, no deploy          |
| `npm run preflight:production` | Safe production configuration checks |

Database scripts run from the repository root: `npm run db:types`, `npm run db:test`, and `npm run db:lint`.

## Catalogue provider

Tests use deterministic MAL fixtures and never call the live API. `MAL_CLIENT_ID` is server-only and the catalogue-only adapter does not use `MAL_CLIENT_SECRET`. The exact MAL image origin is allow-listed in production CSP; raw provider payloads and credentials never reach client code.

See [PRODUCT.md](./PRODUCT.md), [database-schema.md](../docs/database-schema.md), and [authentication-security.md](../docs/authentication-security.md).
