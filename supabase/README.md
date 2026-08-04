# Supabase

SQL migrations and database tests for Not Your Manga.

**Do not store secrets or real user UUIDs in this repo.** Schema documentation: [docs/database-schema.md](../docs/database-schema.md).

## Apply migrations (manual)

```bash
# Review
ls supabase/migrations

# Local (requires Docker + Supabase CLI) — resets local DB
npx supabase start
npx supabase db reset

# Linked remote project — only when you intentionally push
npx supabase db push
```

Or paste ordered `migrations/*.sql` into the Supabase SQL editor. Agents must not run `db push` against production without an explicit request.

## Profiles

After applying `20260723120000_create_profiles.sql` and later profile migrations, email/password signup seeds `public.profiles` from Auth metadata using `username` only.

## Administrator bootstrap (`user_roles`)

After applying `20260725120000_create_user_roles.sql`, administrators are assigned **manually** by Auth user UUID. Do not use email, username, OAuth provider, or `user_metadata`.

There is no public admin-registration route. The first administrator is created through a reviewed migration or the Supabase SQL Editor.

1. Open **Authentication → Users** in the Supabase dashboard and copy the user’s UUID.
2. Insert the trusted role (placeholder UUID only — never commit a real UUID):

```sql
insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000000'::uuid, 'admin')
on conflict (user_id, role) do nothing;
```

3. To remove admin access:

```sql
delete from public.user_roles
where user_id = '00000000-0000-0000-0000-000000000000'::uuid
  and role = 'admin';
```

Ordinary users have no `user_roles` row and are not administrators. Adding `role: "admin"` to Auth `user_metadata` does not grant access.

## Catalogue schema (Task 7+)

Ordered migrations:

1. `20260725130000_create_manga_catalogue.sql` — manga, genres, chapters, covers, pages, statistics skeleton
2. `20260725130100_create_community_tables.sql` — ratings, bookmarks, progress, comments, reports
3. `20260725130200_catalogue_community_rls.sql` — grants, RLS, aggregate triggers
4. `20260725140000_admin_catalogue_rpcs.sql` — atomic manga+genre RPCs and media-safe deletes

Deleting manga/chapters cascades **database** metadata only. Cloudflare R2 objects are **not** deleted by SQL cascades. Hard delete is blocked while cover/page metadata rows exist.

**Admin portal** reads/writes live catalogue + media metadata via TanStack server functions + SSR client (`requireAdmin` / `requireAdminAal2`, RLS). **Public UI** reads published catalogue and ready media under RLS; binaries stay in private R2.

## Regenerating TypeScript types

After applying migrations locally:

```bash
npm run db:types
```

Writes `fullstack/src/types/database.generated.ts`. Do not edit that file by hand.

## Database tests

```bash
npx supabase test db --local
```

pgTAP files: `supabase/tests/database/`. Requires local Supabase. Static migration assertions also run via `npm test` in `fullstack/`.
