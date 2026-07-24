# Not Your Manga

**NotYourManga** — a minimalist manga reading app built with TanStack Start (fullstack).

```
not-your-manga/
└── fullstack/   # React + TanStack Start (UI + server in one app)
```

## Quick start

From the **repo root**:

```bash
npm install
npm run dev
```

Open **http://localhost:8080**. See [fullstack/README.md](./fullstack/README.md) for full docs.

## Workspaces

This repo uses [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces). Install once at the root.

| Command | Runs in |
| --- | --- |
| `npm run dev` | `fullstack` |
| `npm run build` | `fullstack` |
| `npm run preview` | `fullstack` |
| `npm run lint` | `fullstack` |
| `npm run format` | `fullstack` |

Or from the package:

```bash
cd fullstack
npm run dev
```

## Deployment (Vercel)

Deploy the **fullstack** app with the [Vercel CLI](https://vercel.com/docs/cli) or Git integration:

1. **Root Directory:** set to `fullstack` in the Vercel project settings.
2. **Build command:** `npm run build` (usually fine as-is).
3. **Install command:** run from the repo root so workspaces resolve (e.g. install at root, root directory `fullstack`).

Example:

```bash
cd fullstack
vercel
```

## Docs

- [Fullstack](./fullstack/README.md) — app setup, routes, scripts
- [Route access matrix](./docs/route-access-matrix.md) — user states, categories, redirects, server authz policy
- [Database schema](./docs/database-schema.md) — catalogue/community tables, RLS, cascades vs R2
- [Supabase](./supabase/README.md) — migrations and admin bootstrap
