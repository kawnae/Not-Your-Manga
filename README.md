# Not Your Manga

Monorepo for **Kanso** — a minimalist manga reading app.

```
not-your-manga/
├── frontend/   # React + TanStack Start web app (Vercel)
└── backend/    # API server (to be added)
```

## Quick start

From the **repo root**:

```bash
npm install
npm run dev
```

Open **http://localhost:8080**. See [frontend/README.md](./frontend/README.md) for full frontend docs.

## Workspaces

This repo uses [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces). Install once at the root; dependencies are hoisted per package.

| Command | Runs in |
| --- | --- |
| `npm run dev` | `frontend` |
| `npm run build` | `frontend` |
| `npm run preview` | `frontend` |
| `npm run lint` | `frontend` |
| `npm run format` | `frontend` |

Run a script in a specific workspace:

```bash
npm run dev --workspace=frontend
npm run dev --workspace=backend   # once the API exists
```

Or `cd frontend` / `cd backend` and use `npm run` there directly.

## Deployment (Vercel)

Deploy the **frontend** with the [Vercel CLI](https://vercel.com/docs/cli) or Git integration:

1. **Root Directory:** set to `frontend` in the Vercel project settings (or `vercel.json`).
2. **Build command:** `npm run build` (default is usually fine).
3. **Install command:** run from repo root so workspaces resolve, e.g. `cd .. && npm install` if Vercel’s cwd is `frontend`, or link the monorepo root and set root directory to `frontend`.

Example from the repo root after `npm i -g vercel`:

```bash
cd frontend
vercel
```

When the backend exists, deploy it as a **separate** Vercel project (or another host) and point the frontend at it with env vars (e.g. `VITE_API_URL`).

## Docs

- [Frontend](./frontend/README.md) — app setup, routes, scripts
- [Backend](./backend/README.md) — placeholder for the API
