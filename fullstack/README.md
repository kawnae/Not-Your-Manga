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

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server with hot reload |
| `npm run build` | Create a production build in `.output/` |
| `npm run build:dev` | Build in development mode |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run format` | Format the codebase with Prettier |

### Type checking

There is no dedicated `typecheck` script, but you can run:

```bash
npx tsc --noEmit
```

## Pages & routes

Routes live in `src/routes/` (file-based routing). `routeTree.gen.ts` is auto-generated — do not edit it manually.

| Route | File |
| --- | --- |
| `/` | `src/routes/index.tsx` |
| `/library` | `src/routes/library.tsx` |
| `/sign-in` | `src/routes/sign-in.tsx` |
| `/sign-up` | `src/routes/sign-up.tsx` |
| `/library?tab=edit-profile` | Edit Profile tab inside `src/routes/library.tsx` |
| `/manga/:slug` | `src/routes/manga.$slug.index.tsx` |
| `/manga/:slug/chapter/:chapterId` | `src/routes/manga.$slug.chapter.$chapterId.tsx` |

The app shell (HTML layout, global providers) is in `src/routes/__root.tsx`.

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

## Current behavior (demo data)

- **Manga content** is static mock data in `src/lib/manga-data.ts` with local images under `src/assets/`.
- **Authentication** uses Supabase email/password with SSR cookie sessions (`src/lib/auth.functions.ts`). `/library` is protected via `_authenticated` layout + `getUser()` server checks.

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

| File | Use |
| --- | --- |
| `src/lib/supabase/client.ts` | Browser client (publishable key) |
| `src/lib/supabase/server.server.ts` | Per-request cookie SSR client (server-only) |
| `src/lib/supabase/admin.server.ts` | Privileged server-only client (`SUPABASE_SECRET_KEY`; username→email only) |
| `src/lib/supabase/env.ts` | Public env validation |
| `src/lib/supabase/env.server.ts` | Server-only `APP_URL` / secret helpers |
| `src/lib/auth.functions.ts` | Sign-in, sign-up, Google OAuth start, session, profile server functions |
| `src/routes/auth.callback.tsx` | Shared PKCE / email-confirmation / OAuth callback |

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
