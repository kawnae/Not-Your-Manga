# NotYourManga — Fullstack

A minimalist manga reading app with a calm, distraction-free interface. Browse series, read chapters, manage a personal library, and sign in.

This package is the TanStack Start app (UI + server) at `fullstack/`. Production deploys to **Cloudflare Workers**.

## Tech stack

- **React 19** + **TypeScript**
- **[TanStack Start](https://tanstack.com/start)** — file-based routing and SSR
- **[TanStack Router](https://tanstack.com/router)** + **[TanStack Query](https://tanstack.com/query)**
- **[Vite 8](https://vite.dev)** — dev server and bundler
- **[Tailwind CSS v4](https://tailwindcss.com)** + **[shadcn/ui](https://ui.shadcn.com)** components
- **[Nitro](https://nitro.build)** — production server build (Cloudflare Workers preset)
- **Supabase** — PostgreSQL + Auth
- **Cloudflare R2** — private manga media storage

## Prerequisites

- **Node.js 20+** (recommended)
- **npm** (comes with Node)
- **Docker** — for local Supabase (`npx supabase start`)

## Getting started

**From the repo root** (recommended):

```bash
npm install
npm run dev
```

**Or from this folder:**

```bash
cd fullstack
npm install
npm run dev
```

Open **http://localhost:8080**. If port 8080 is in use, Vite picks the next available port.

Copy `fullstack/.env.example` to `fullstack/.env.local` and fill in Supabase, `APP_URL`, Turnstile test keys, and server-only secrets.

## Scripts

| Command                        | Description                            |
| ------------------------------ | -------------------------------------- |
| `npm run dev`                  | Development server with hot reload     |
| `npm run build`                | Production build in `.output/`         |
| `npm run build:dev`            | Development-mode build                 |
| `npm run preview`              | Serve the production build locally     |
| `npm run typecheck`            | TypeScript (`tsc --noEmit`)            |
| `npm run lint`                 | ESLint                                 |
| `npm run format`               | Prettier write                         |
| `npm run format:check`         | Prettier check                         |
| `npm run test`                 | Node test runner (unit tests)          |
| `npm run deploy:dry-run`       | Wrangler bundle validation             |
| `npm run preflight:production` | Production configuration validation    |
| `npm run cf:types`             | Regenerate `worker-configuration.d.ts` |
| `npm run r2:check`             | Validate local R2 configuration        |

From the repo root: `npm run db:types`, `npm run db:test`, `npm run release:check`.

## Pages & routes

Routes live in `src/routes/` (file-based routing). `routeTree.gen.ts` is auto-generated — do not edit it manually.

| Route                             | Access            | File                                    |
| --------------------------------- | ----------------- | --------------------------------------- |
| `/`                               | Public            | `index.tsx`                             |
| `/manga/:slug`                    | Public            | `manga.$slug.index.tsx`                 |
| `/manga/:slug/chapter/:chapterId` | Public            | `manga.$slug.chapter.$chapterId.tsx`    |
| `/media/covers/$coverId`          | Public            | `media/covers.$coverId.ts`              |
| `/media/pages/$pageId`            | Public            | `media/pages.$pageId.ts`                |
| `/healthz`                        | Public liveness   | `healthz.ts`                            |
| `/robots.txt`                     | Public (server)   | `src/server.ts`                         |
| `/sitemap.xml`                    | Public (server)   | `src/server.ts`                         |
| `/sign-in`, `/sign-up`            | Guest-only        | `sign-in.tsx`, `sign-up.tsx`            |
| `/auth/callback`                  | Auth callback     | `auth.callback.tsx`                     |
| `/onboarding/profile`             | Onboarding        | `_authenticated/onboarding.profile.tsx` |
| `/library`                        | Authenticated     | `_authenticated/library.tsx`            |
| `/settings/security`              | Authenticated     | `_authenticated/settings.security.tsx`  |
| `/admin/*`                        | Admin-only (AAL2) | `admin*.tsx`                            |

Authoritative policy: [docs/route-access-matrix.md](../docs/route-access-matrix.md).

## Current behavior

- **Public catalogue, reader, and library** use live Supabase data under RLS.
- **Covers and chapter pages** are served from private R2 via `/media/covers/$id` and `/media/pages/$id`.
- **Admin AAL2** can manage catalogue CRUD, upload covers/chapter pages through presigned R2 PUTs, and moderate community content.
- **Library bookmarks and reading progress** are implemented for signed-in users with community access.
- **Task 15 moderation** — comments, reports, suspensions, bans, reinstatement, and audit logs.
- **Legal/privacy subsystem removed** — `/terms`, `/privacy`, `/cookies`, and `/copyright` are not part of the app.
- **Authentication** — Supabase email/password + Google OAuth with SSR cookie sessions, CSRF, Turnstile on public auth, and administrator TOTP MFA.
- Generated DB types: `src/types/database.generated.ts` — regenerate with `npm run db:types` from the repo root after migrations.

## Production build

```bash
npm run build
npm run preview
```

The build outputs to `fullstack/.output/`. Nitro targets **Cloudflare Workers** (`wrangler deploy`). See [docs/production-release.md](../docs/production-release.md).

Build-time public variables (`VITE_*`) must be present in the environment when running `npm run build`. Server-only secrets are configured as Worker secrets and are not embedded in the client bundle.

## Linting & formatting

```bash
npm run lint
npm run format
npm run format:check
```

## Supabase

| File                                | Use                                         |
| ----------------------------------- | ------------------------------------------- |
| `src/lib/supabase/client.ts`        | Browser client                              |
| `src/lib/supabase/server.server.ts` | Per-request SSR client                      |
| `src/lib/supabase/admin.server.ts`  | Privileged server-only client               |
| `src/lib/supabase/env.server.ts`    | `APP_URL` and secret helpers                |
| `src/features/admin/catalogue/`     | Admin manga/genre server functions          |
| `src/features/admin/chapters/`      | Admin chapter server functions              |
| `src/features/catalogue/`           | Public catalogue + library server functions |
| `src/features/community/`           | Comments and moderation                     |
| `src/features/media/`               | R2 upload intent, finalize, and delivery    |

See [docs/authentication-security.md](../docs/authentication-security.md) and [docs/cloudflare-r2-setup.md](../docs/cloudflare-r2-setup.md).
