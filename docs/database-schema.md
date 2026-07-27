# Database schema (Task 7)

Version-controlled PostgreSQL schema for NotYourManga catalogue, media metadata, and community activity.

**Admin portal catalogue CRUD and R2 media uploads are connected** (manga, genres, chapters, covers, pages, dashboard metrics). Public homepage, manga detail, reader, and library use live Supabase/R2 data under RLS. Comment moderation, reporting, suspensions/bans, and audit logs are connected (Task 15).

Migrations live in `supabase/migrations/`. Do not store email addresses or image binaries in PostgreSQL. Store R2 **object keys** only (never permanent signed URLs).

## Tables

| Table | Purpose |
| --- | --- |
| `manga` | Series catalogue metadata |
| `genres` / `manga_genres` | Controlled genre vocabulary + relationships |
| `chapters` | Chapter metadata (no page blobs) |
| `manga_covers` | Cover history + active cover metadata |
| `chapter_pages` | Ordered page metadata (R2 keys) |
| `manga_statistics` | Trigger-maintained public aggregates |
| `ratings` | Private 1–5 ratings |
| `bookmarks` | Private library bookmarks |
| `reading_progress` | Private chapter progress |
| `comments` | Manga/chapter comments + moderation status |
| `comment_reports` | User reports on comments |

Existing auth tables remain: `profiles`, `user_roles`.

## ER diagram

```mermaid
erDiagram
  profiles ||--o{ manga : created_by
  profiles ||--o{ chapters : created_by
  profiles ||--o{ manga_covers : uploaded_by
  profiles ||--o{ chapter_pages : uploaded_by
  profiles ||--o{ ratings : rates
  profiles ||--o{ bookmarks : bookmarks
  profiles ||--o{ reading_progress : tracks
  profiles ||--o{ comments : authors
  profiles ||--o{ comment_reports : reports

  manga ||--o{ manga_genres : has
  genres ||--o{ manga_genres : tagged
  manga ||--o{ chapters : contains
  manga ||--|| manga_statistics : aggregates
  manga ||--o{ manga_covers : covers
  manga ||--o{ ratings : rated
  manga ||--o{ bookmarks : bookmarked
  manga ||--o{ comments : discussed

  chapters ||--o{ chapter_pages : pages
  chapters ||--o{ reading_progress : progress
  chapters ||--o{ comments : discussed

  comments ||--o{ comment_reports : flagged
```

## Cascades vs R2

| Action | Database | R2 objects |
| --- | --- | --- |
| Delete manga | Cascades chapters, pages, covers, genres links, ratings, bookmarks, comments, reports, progress, statistics | **Not deleted** — future admin workflow must delete objects then DB rows |
| Delete chapter | Cascades pages, chapter comments/reports, progress | **Not deleted** |
| Delete profile | Cascades owned ratings/bookmarks/progress/reports/comments; `created_by` / `uploaded_by` become null | Unchanged |

Never use DB triggers to call external R2 APIs.

## Public vs private data

**Safe for direct public reads (RLS):** published manga; published chapters of published manga; active ready covers; ready pages of public chapters; genres; statistics for published manga; visible comments on published content.

**Private (own rows only):** ratings, bookmarks, reading progress, own comment reports. Admins **do not** automatically read other users’ ratings/bookmarks/progress.

**Admin-only writes:** catalogue + media metadata, genre management, comment moderation fields, report review.

## Statistics

`manga_statistics` is created with each manga. Clients have **SELECT only**. Triggers refresh:

- `rating_average` / `rating_count`
- `bookmark_count`
- `published_chapter_count`
- visible `comment_count` (manga + chapter comments on that series)

`view_count` stays `0` until a controlled server function exists. Do not accept browser-supplied aggregates.

## Comment moderation approach

Ordinary users may update only `body` / `is_spoiler` on their own **visible** comments. A `BEFORE UPDATE` trigger (`protect_comment_moderation_fields`) blocks changes to ownership, target, and moderation columns unless `public.is_admin_aal2()`. This prevents resetting `status` to `visible` after moderation. Hard delete by users is not granted; future privileged server ops may soft-remove.

## Reading progress note

`last_page_number` is not constrained to the current page count in SQL because pages can be reordered/replaced. Future TanStack server operations must validate against live ready pages.

## Authz model

- Catalogue admin checks: `public.is_admin_aal2()` (trusted `public.user_roles` **and** JWT `aal=aal2`). Never `user_metadata` / email. Role-only helper `public.is_admin()` remains for non-AAL checks if needed.
- Migration `20260725150000_admin_aal2_enforcement.sql` upgrades admin RLS policies, catalogue RPCs, and the comment moderation trigger to `is_admin_aal2()`.
- Migration `20260726020000_rls_performance_advisor.sql` keeps the same authorization semantics while clearing Performance Advisor noise: wraps `auth.uid()` / `auth.jwt()` in scalar subqueries, splits admin `FOR ALL` writes into insert/update/delete, and OR-combines overlapping permissive SELECT/UPDATE policies per role.
- Ownership: `(select auth.uid())`.
- Future mutations must use TanStack Start + `requireUser()` / `requireAdmin()`; route guards are not enough.

## Shared TypeScript / Zod

Under `fullstack/src/features/{manga,chapters,comments,library,uploads}/schema.ts`. Client input schemas use `.strict()` and omit privileged IDs (`user_id`, `created_by`, moderation fields, etc.). DB constraints remain authoritative.

## Admin catalogue RPCs

Migration `20260725140000_admin_catalogue_rpcs.sql` (updated by `20260725150000_admin_aal2_enforcement.sql`) adds `SECURITY INVOKER` functions (locked `search_path`, `is_admin_aal2()` check, execute granted to `authenticated` only):

| Function | Purpose |
| --- | --- |
| `admin_create_manga_with_genres` | Atomic manga insert + genre links; `created_by = auth.uid()` |
| `admin_update_manga_with_genres` | Atomic manga update + genre replacement |
| `admin_delete_manga_safe` | Title-confirmed hard delete; blocked if covers/pages metadata exist |
| `admin_delete_chapter_safe` | Hard delete; blocked if `chapter_pages` exist |

App catalogue CRUD uses the SSR cookie client + `requireAdmin()` — never the secret/service-role client.

## Migration application (manual — do not auto-push)

1. Review pending files in `supabase/migrations/` (`20260725130000_*` … `20260725130200_*`).
2. Install CLI + Docker; from repo root: `npx supabase link` (if needed).
3. Dry run / local: `npx supabase db reset` (destroys local DB) or apply SQL in a branch project.
4. Apply: `npx supabase db push` **only when you intentionally target the linked project**.
5. Confirm tables + RLS in Dashboard → Table Editor / Authentication policies.
6. Run advisors in Dashboard; run `npx supabase db lint` when available.
7. Run `npx supabase test db` for pgTAP under `supabase/tests/database/`.
8. Smoke-test existing Auth, profiles, and admin role bootstrap — they must still work.
9. Do **not** insert production catalogue data or new admins in this task.

### Rollback considerations

Prefer forward-fix migrations. Rolling back drops dependent community/catalogue objects and statistics. R2 keys in deleted rows are orphaned until a cleanup job runs.

## Local test requirements

pgTAP tests require Docker and the Supabase CLI. This environment may not have them; static SQL assertions live in `fullstack/src/lib/admin/catalogue-migration.test.ts` and Zod tests under `fullstack/src/features/**`.
