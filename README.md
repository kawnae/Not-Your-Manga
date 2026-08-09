# NotYourManga

NotYourManga is a calm, minimal manga, manhwa, and manhua discovery and tracking platform. It helps people discover titles, keep a personal list, assign one of five statuses, record chapter/volume progress, rate titles on NotYourManga’s local 1–5 scale, and join manga-level discussions.

It is not a manga reader. The application does not host chapters, page images, or downloadable manga content.

## Repository

```text
not-your-manga/
├── fullstack/   # React + TanStack Start UI and server boundary
├── supabase/    # PostgreSQL forward migrations and pgTAP tests
└── docs/        # Security, operations, and release runbooks
```

## Architecture

```text
Browser
  → TanStack Router / TanStack Start server functions
    → MyAnimeList catalogue API (transient discovery metadata)
    → Supabase PostgreSQL (local references, tracker state, ratings, comments)
    → Cloudflare R2 (profile avatars and profile covers only)
```

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS v4, shadcn/ui |
| Full-stack boundary | TanStack Start, TanStack Router, TanStack Query, Zod |
| Runtime | Cloudflare Workers via Nitro/Wrangler |
| Database/auth | Supabase PostgreSQL, RLS, Supabase Auth |
| Bot protection | Cloudflare Turnstile |
| Catalogue | MyAnimeList via a server-only normalized adapter |
| Profile media | Cloudflare R2 via a native Worker binding |

Search/browse results remain transient. A normalized manga reference is materialized in Supabase only when local NotYourManga data needs a stable internal UUID. The browser never calls a catalogue provider directly and never receives provider credentials.

MyAnimeList is the configured catalogue provider. Search and discovery remain transient; the app stores only normalized references for locally relevant titles. Existing legacy references remain visible until deliberately reconciled.

## Quick start

```bash
npm install
cp fullstack/.env.example fullstack/.env.local
npx supabase start
npx supabase db reset
npm run dev
```

Open `http://localhost:8080`.

## Common commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the TanStack app |
| `npm run typecheck` | TypeScript validation |
| `npm run lint` | ESLint validation |
| `npm test` | Application/unit tests |
| `npm run format:check` | Prettier validation |
| `npm run build` | Production build |
| `npm run db:test` | Local pgTAP suite |
| `npm run db:lint` | Local Supabase schema lint |
| `npm run db:types` | Regenerate database types from local Supabase |
| `npm run deploy:dry-run` | Build/validate the Worker bundle without deploying |
| `npm run preflight:production` | Validate production configuration and approval gates |
| `npm run release:check` | Run the ordered non-deploy release checks |

## Data and security rules

- Stable internal manga UUIDs remain the foreign-key boundary for lists, ratings, comments, and moderation.
- External identity is unique by `(source, external_id)`; no fuzzy migration matching occurs.
- Tracker ownership comes from the verified Supabase session, never browser-supplied user IDs.
- Suspended or banned accounts cannot mutate tracker/community data.
- Lifetime chapter totals are high-water aggregates: lowering progress or removing a title never decreases them.
- Local 1–5 ratings are separate from any external provider score.
- Existing chapter comments are reparented to manga while retaining optional legacy chapter context.
- Server secrets never use a `VITE_` prefix.

## Production configuration

Public build-time variables are `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY`. Server-only variables include `SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_KEY`, `CATALOGUE_PROVIDER=myanimelist`, and `MAL_CLIENT_ID`.

The existing `not-your-manga-media` bucket is reused only for user-scoped `profiles/<user-id>/avatars/` and `profiles/<user-id>/covers/` objects. Reader-era manga/chapter objects are not referenced or deleted by the application; their cleanup is a separate approved operation after production acceptance.

## Documentation

- [Product definition](./fullstack/PRODUCT.md)
- [Full-stack application](./fullstack/README.md)
- [Database schema](./docs/database-schema.md)
- [Route access matrix](./docs/route-access-matrix.md)
- [Authentication security](./docs/authentication-security.md)
- [Community moderation](./docs/community-moderation.md)
- [Production release](./docs/production-release.md)
- [Production smoke test](./docs/production-smoke-test.md)
- [Supabase](./supabase/README.md)
