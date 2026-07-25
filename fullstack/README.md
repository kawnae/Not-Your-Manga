# NotYourManga — Fullstack

A minimalist manga reading app with a calm, distraction-free interface. Browse series, read chapters, manage a personal library, and sign in.

This package is the TanStack Start app (UI + server) at `fullstack/`.

## Tech stack

- **React 19** + **TypeScript**
- **[TanStack Start](https://tanstack.com/start)** — file-based routing and SSR
- **[TanStack Router](https://tanstack.com/router)** + **[TanStack Query](https://tanstack.com/query)**
- **[Vite 8](https://vite.dev)** — dev server and bundler
- **[Tailwind CSS v4](https://tailwindcss.com)** + **[shadcn/ui](https://ui.shadcn.com)** components
- **[Nitro](https://nitro.build)** — production server build (Cloudflare Workers preset by default)

## Prerequisites

- **Node.js 20+** (recommended)
- **npm** (comes with Node)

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

Open **http://localhost:8080** in your browser. If port 8080 is in use, Vite will pick the next available port and print it in the terminal.

## Scripts

| Command             | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Start the development server with hot reload |
| `npm run build`     | Create a production build in `.output/`      |
| `npm run build:dev` | Build in development mode                    |
| `npm run preview`   | Serve the production build locally           |
| `npm run lint`      | Run ESLint                                   |
| `npm run format`    | Format the codebase with Prettier            |

### Type checking

There is no dedicated `typecheck` script, but you can run:

```bash
npx tsc --noEmit
```

## Pages & routes

Routes live in `src/routes/` (file-based routing). `routeTree.gen.ts` is auto-generated — do not edit it manually.

| Route                                                  | Access category | File                                    |
| ------------------------------------------------------ | --------------- | --------------------------------------- |
| `/`                                                    | Public          | `index.tsx`                             |
| `/manga/:slug`                                         | Public          | `manga.$slug.index.tsx`                 |
| `/manga/:slug/chapter/:chapterId`                      | Public          | `manga.$slug.chapter.$chapterId.tsx`    |
| `/sign-in`                                             | Guest-only      | `sign-in.tsx`                           |
| `/sign-up`                                             | Guest-only      | `sign-up.tsx`                           |
| `/auth/callback`                                       | Auth callback   | `auth.callback.tsx`                     |
| `/onboarding/profile`                                  | Onboarding      | `_authenticated/onboarding.profile.tsx` |
| `/library`                                             | Authenticated   | `_authenticated/library.tsx`            |
| `/admin/sign-in`                                       | Admin entry     | `admin.sign-in.tsx`                     |
| `/admin` (+ manga, chapters, uploads, comments, users) | Admin-only      | `admin*.tsx`                            |

Authoritative policy: [docs/route-access-matrix.md](../docs/route-access-matrix.md). Pure helpers live in `src/lib/auth/route-access.ts`. New leaf routes must be added to `ROUTE_ACCESS_INVENTORY`.

The app shell (HTML layout, global providers) is in `src/routes/__root.tsx`. Root `beforeLoad` loads `getRouteAccessContext()` once per navigation.

## Project structure

```
fullstack/
├── src/
│   ├── routes/          # Pages (TanStack Router file routes)
│   ├── components/      # React components (incl. shadcn/ui)
│   ├── lib/             # Auth, manga data, utilities
│   ├── assets/          # Cover images and reader page images
│   ├── styles.css       # Global styles + Tailwind
│   ├── router.tsx       # Router setup
│   ├── start.ts         # TanStack Start instance + middleware
│   └── server.ts        # SSR server entry wrapper
├── public/              # Static files (e.g. favicon.ico)
└── vite.config.ts       # Vite / TanStack Start config
```

Path alias: `@/` maps to `src/` (see `tsconfig.json`).

## Current behavior

- **Public catalogue, reader, and library** read live Supabase data under RLS. Covers and chapter pages are served from private Cloudflare R2 via `/media/covers/$id` and `/media/pages/$id`.
- **Admin AAL2** can upload covers and chapter pages through short-lived presigned R2 PUTs; metadata lives in `manga_covers` / `chapter_pages`.
- **Authentication** uses Supabase email/password + Google OAuth with SSR cookie sessions.
- **Route access** is centralized (`route-access.ts` + `getRouteAccessContext`). `/library` and `/admin/*` use `beforeLoad` decisions; private server ops still call `requireUser()` / `requireAdmin()` / `requireAdminAal2()`.
- Comment moderation and user suspension remain deferred (admin pages show truthful empty states).
- Generated DB types: `src/types/database.generated.ts` — regenerate with `npm run db:types` from the repo root after migrations.
- R2 manual setup: [docs/cloudflare-r2-setup.md](../docs/cloudflare-r2-setup.md).

## Production build

```bash
npm run build
npm run preview
```

The build outputs to `fullstack/.output/`. By default, Nitro targets **Cloudflare Workers**. For **Vercel**, set the Vercel project **Root Directory** to `fullstack` and deploy with the Vercel CLI or Git integration. Adjust `vite.config.ts` if you need a different host (see [TanStack Start deployment docs](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)).

## Linting & formatting

ESLint and Prettier are configured via `eslint.config.js`. Run `npm run lint` before committing, and `npm run format` to auto-fix formatting.

## Notes

- This project uses **npm** (`package-lock.json`). Bun is not required.
- Path aliases (`@/…`) are resolved via Vite’s native `resolve.tsconfigPaths` (see `vite.config.ts`).

## Supabase

Clients and auth helpers:

| File                                              | Use                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/lib/supabase/client.ts`                      | Browser client (publishable key)                                                                        |
| `src/lib/supabase/server.server.ts`               | Per-request cookie SSR client (server-only)                                                             |
| `src/lib/supabase/admin.server.ts`                | Privileged server-only client (`SUPABASE_SECRET_KEY`; username→email only — **not** for catalogue CRUD) |
| `src/features/admin/catalogue/`                   | Admin manga/genre server functions + repository                                                         |
| `src/features/admin/chapters/`                    | Admin chapter server functions + repository                                                             |
| `src/types/database.generated.ts`                 | Generated Supabase `Database` types (`npm run db:types`)                                                |
| `src/lib/supabase/env.ts`                         | Public env validation                                                                                   |
| `src/lib/supabase/env.server.ts`                  | Server-only `APP_URL` / secret helpers                                                                  |
| `src/lib/auth.functions.ts`                       | Sign-in, sign-up, Google OAuth start, session, profile, scoped sign-out                                 |
| `src/lib/auth/password.functions.ts`              | Confirmation resend, forgot-password, recovery password update                                          |
| `src/lib/auth/mfa.functions.ts`                   | TOTP enroll/challenge/verify/unenroll and security settings                                             |
| `src/lib/auth/recovery.functions.ts`              | Recovery-session gate for `/auth/update-password`                                                       |
| `src/routes/auth.callback.tsx`                    | Shared PKCE callback (signup, OAuth, recovery purpose)                                                  |
| `src/routes/forgot-password.tsx`                  | Password reset request                                                                                  |
| `src/routes/auth.update-password.tsx`             | Recovery password completion                                                                            |
| `src/routes/auth.mfa.tsx`                         | MFA challenge transition                                                                                |
| `src/routes/_authenticated/settings.security.tsx` | Security settings + MFA enrollment                                                                      |

See also: [`docs/authentication-security.md`](../docs/authentication-security.md) for dashboard checks, Google identity notes, and rate-limit limitations.

Copy `fullstack/.env.example` to `fullstack/.env.local` and fill in:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `APP_URL` (app origin for auth redirects, e.g. `http://localhost:8080`)
- `SUPABASE_SECRET_KEY` (server-only — required for username login; never use a `VITE_` prefix)

Never put secret keys in `VITE_*` variables. Auth uses Supabase email/password and Google OAuth with SSR cookies; profiles live in `public.profiles` (`username`, `display_name`). Apply SQL migrations under `/supabase/migrations`.

### Google OAuth (dashboard)

Google client secrets stay in the Supabase dashboard / Google Cloud Console — **not** in this repo or in `VITE_*` env vars.

1. In **Supabase Dashboard → Authentication → Providers → Google**, enable Google and paste the Google OAuth **Client ID** and **Client secret**.
2. Copy the **Callback URL** Supabase shows for the Google provider.
3. In **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client**, add that Supabase callback URL under **Authorized redirect URIs**.
4. In **Supabase → Authentication → URL configuration**, add your app callback to the redirect allow-list:
   - `{APP_URL}/auth/callback`  
     Example local: `http://localhost:8080/auth/callback`
5. Keep `APP_URL` as a **server** env var (see `.env.example`). Do not expose Google client secrets to the browser.
