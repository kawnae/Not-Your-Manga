# Not Your Manga

**NotYourManga** — a minimalist manga reading app built with TanStack Start on Cloudflare Workers.

```
not-your-manga/
├── fullstack/   # React + TanStack Start full-stack app
├── supabase/    # PostgreSQL migrations and database tests
└── docs/        # Operations, security, and release runbooks
```

## Quick start

From the **repo root**:

```bash
npm install
npm run dev
```

Open **http://localhost:8080**. See [fullstack/README.md](./fullstack/README.md) for app docs.

## Architecture

| Layer | Technology |
| --- | --- |
| UI + server | TanStack Start (React 19, TypeScript, Vite 8, Nitro) |
| Production host | Cloudflare Workers (`app` → `https://app.notyourmanga.workers.dev`) |
| Database + auth | Supabase PostgreSQL + Supabase Auth (SSR cookies) |
| Media | Private Cloudflare R2 bucket `not-your-manga-media` |

## Common commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start local development server |
| `npm run build` | Production build to `fullstack/.output/` |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run test` | Application unit tests |
| `npm run format` | Format with Prettier |
| `npm run format:check` | Verify formatting |
| `npm run db:test` | Local pgTAP database tests |
| `npm run db:lint` | Supabase schema lint |
| `npm run db:types` | Regenerate `database.generated.ts` |
| `npm run deploy:dry-run` | Wrangler bundle validation (no deploy) |
| `npm run preflight:production` | Production configuration validation |
| `npm run release:check` | Ordered repository release checks |

### Production build-time `VITE_*` values

Vite inlines `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_TURNSTILE_SITE_KEY` at **build time**. Supply them through the environment used to run `npm run build` (for example `fullstack/.env.production` locally, or CI/worker build secrets in deployment). Never commit real production values.

Server-only secrets (`SUPABASE_SECRET_KEY`, R2 keys, `TURNSTILE_SECRET_KEY`) must use Worker secrets or local `.env.local` and must never use a `VITE_` prefix.

## Deployment

Production deploys to **Cloudflare Workers** with Wrangler. See:

- [Production release runbook](./docs/production-release.md)
- [Production backup and restoration](./docs/production-backup-restore.md)
- [Custom domain checklist](./docs/custom-domain-checklist.md)
- [Production smoke-test checklist](./docs/production-smoke-test.md)

Do not deploy until preflight, backups, migration review, and smoke tests are complete.

## Docs

- [Fullstack app](./fullstack/README.md)
- [Route access matrix](./docs/route-access-matrix.md)
- [Database schema](./docs/database-schema.md)
- [Authentication security](./docs/authentication-security.md)
- [Security hardening](./docs/security-hardening.md)
- [Cloudflare R2 setup](./docs/cloudflare-r2-setup.md)
- [Turnstile setup](./docs/turnstile-setup.md)
- [Community moderation](./docs/community-moderation.md)
- [Monitoring plan](./docs/production-monitoring.md)
- [Supabase](./supabase/README.md)
