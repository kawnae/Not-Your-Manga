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

## Colour System

NotYourManga uses a single green palette for all website-owned interface colours. Layout, typography, and behaviour are independent of this system.

### Brand colour

| Token | Hex | Role |
| --- | --- | --- |
| Primary | `#2F9E7F` | Main brand colour, primary actions, interactive emphasis, focus accents, logo green |

Primary is shared in light and dark mode. Primary buttons and icons use `#010504` text on `#2F9E7F`.

### Complete light-mode palette

| Token name | Hex | Semantic role | Typical use |
| --- | --- | --- | --- |
| Light Background | `#FFFDFA` | Main page background | `html`/`body`, page chrome |
| Light Surface | `#C5D1CC` | Raised surfaces | Cards, navigation, dialogs, popovers |
| Light Muted Surface | `#99C4B4` | Muted / selected | Borders, muted controls, disabled (light) |
| Light Secondary | `#72B89F` | Secondary interactive | Secondary buttons, selected search rows |
| Light Accent | `#4FAB8E` | Accent / hover | Accent buttons, hover emphasis, badges |
| Brand Primary | `#2F9E7F` | Primary actions | CTA buttons, brand accents |
| Light Primary Active | `#1E7861` | Active / pressed | Pressed states, focus ring |
| Light Strong | `#105243` | Strong supporting text | Muted body copy, metadata |
| Light Deep | `#072B25` | Deep / inverse surface | Footer, destructive surface |
| Light Text | `#010504` | Main foreground | Body text, shadows, primary button text |

### Complete dark-mode palette

| Token name | Hex | Semantic role | Typical use |
| --- | --- | --- | --- |
| Dark Background | `#1D1D1D` | Main page background | `html`/`body` |
| Dark Surface | `#172D27` | Ordinary raised surface | Navigation, cards |
| Dark Elevated Surface | `#1C3D34` | Elevated surface | Dropdowns, dialogs, popovers, muted |
| Dark Border Surface | `#205244` | Borders / secondary | Borders, inputs, secondary buttons |
| Dark Muted | `#266E5A` | Disabled | Disabled controls |
| Dark Secondary | `#2B896F` | Hover / selected | Selected rows, supporting actions |
| Dark Accent | `#499C82` | Accent | Accent controls, highlighted states |
| Dark Soft Accent | `#6DB098` | Soft emphasis | Focus ring, soft labels |
| Dark Muted Text | `#95BFAF` | Secondary text | Metadata, placeholders |
| Dark Text | `#C1CDC8` | Main foreground | Body text |

Shared with light mode: Brand Primary `#2F9E7F`, deepest shadow/inverse foundation `#010504`.

### Semantic token mapping

Defined in `fullstack/src/styles.css` (`:root` and `.dark`):

| Token | Light | Dark |
| --- | --- | --- |
| `background` | `#FFFDFA` | `#1D1D1D` |
| `foreground` | `#010504` | `#C1CDC8` |
| `card` | `#C5D1CC` | `#172D27` |
| `popover` | `#C5D1CC` | `#1C3D34` |
| `primary` | `#2F9E7F` | `#2F9E7F` |
| `primary-foreground` | `#010504` | `#010504` |
| `secondary` | `#72B89F` | `#205244` |
| `muted` | `#99C4B4` | `#1C3D34` |
| `muted-foreground` | `#105243` | `#95BFAF` |
| `accent` | `#4FAB8E` | `#499C82` |
| `border` | `#99C4B4` | `#205244` |
| `input` | `#C5D1CC` | `#172D27` |
| `ring` | `#1E7861` | `#6DB098` |

### Accessibility guidance

- Primary buttons use `#010504` text on `#2F9E7F`.
- Light-mode body text uses `#010504`; muted text uses `#105243`.
- Dark-mode body text uses `#C1CDC8`; muted text uses `#95BFAF`.
- Normal text targets at least `4.5:1` contrast.
- Large text and meaningful component boundaries target at least `3:1`.
- Semantic states (error, delete, loading, disabled) must not rely on colour alone — keep labels, icons, and confirmation copy.

### Exceptions

The palette does **not** recolour:

- Manga covers, pages, and panels
- User-uploaded images and avatars
- Official third-party brand assets (Google, Apple, GitHub, LinkedIn marks)

Source of truth: `fullstack/src/styles.css`. Prefer semantic tokens (`bg-background`, `text-foreground`, `bg-primary`, CSS variables) over raw hex in components.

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
