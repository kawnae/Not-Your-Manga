# Kanso — Frontend

A minimalist manga reading web app with a calm, distraction-free interface. Browse series, read chapters, manage a personal library, and sign in.

This package lives in the monorepo at `frontend/`. The API will live in `backend/` (not implemented yet).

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
cd frontend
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
| `/profile/edit` | `src/routes/profile.edit.tsx` |
| `/manga/:slug` | `src/routes/manga.$slug.index.tsx` |
| `/manga/:slug/chapter/:chapterId` | `src/routes/manga.$slug.chapter.$chapterId.tsx` |

The app shell (HTML layout, global providers) is in `src/routes/__root.tsx`.

## Project structure

```
frontend/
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
- **Authentication** is client-side only (`localStorage` via `src/lib/auth.ts`). There is no real backend or database yet.

## Production build

```bash
npm run build
npm run preview
```

The build outputs to `frontend/.output/`. By default, Nitro targets **Cloudflare Workers**. For **Vercel**, set the Vercel project **Root Directory** to `frontend` and deploy with the Vercel CLI or Git integration. Adjust `vite.config.ts` if you need a different host (see [TanStack Start deployment docs](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)).

## Linting & formatting

ESLint and Prettier are configured via `eslint.config.js`. Run `npm run lint` before committing, and `npm run format` to auto-fix formatting.

## Notes

- This project uses **npm** (`package-lock.json`). Bun is not required.
- Path aliases (`@/…`) are resolved via Vite’s native `resolve.tsconfigPaths` (see `vite.config.ts`).
