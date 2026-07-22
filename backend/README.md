# Backend

API server for Not Your Manga. **Not implemented yet.**

This folder is reserved for your backend (REST/GraphQL API, auth, database, etc.).

## Planned setup

When you add a backend, common choices include:

- **Node.js** — Express, Fastify, or Hono
- **Database** — PostgreSQL, Supabase, etc.
- **Auth** — sessions, JWT, or a provider like Clerk/Auth.js

The frontend currently uses mock data and `localStorage` auth in `frontend/src/lib/`.

## Local development (future)

Once implemented, you will likely run:

```bash
# From the repo root
npm run dev --workspace=backend

# Or from this folder
cd backend
npm run dev
```

## Deployment

You can deploy the backend separately from the frontend (e.g. Railway, Fly.io, or Vercel serverless functions in this folder). The frontend on Vercel would call the backend via environment variables such as `VITE_API_URL`.
