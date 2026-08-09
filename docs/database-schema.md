# Database schema

NotYourManga stores locally owned tracker/community data and lightweight references to externally sourced manga metadata. It does not store readable chapters, pages, image binaries, or a complete external catalogue mirror.

Migrations live in `supabase/migrations/`. The tracker transition is split into expansion, application cutover, and post-acceptance cleanup migrations.

## Entity model

```mermaid
erDiagram
  auth_users ||--|| profiles : owns
  profiles ||--o| profile_media : has
  profiles ||--o{ library_entries : tracks
  profiles ||--|| tracking_statistics : accumulates
  profiles ||--o{ ratings : rates
  profiles ||--o{ comments : writes
  profiles ||--o{ comment_reports : submits
  profiles ||--o{ user_roles : assigned
  profiles ||--o| user_moderation_status : receives
  profiles ||--o{ moderation_actions : appears_in

  manga ||--|| manga_statistics : aggregates
  manga ||--o{ library_entries : tracked_in
  manga ||--o{ ratings : rated_on
  manga ||--o{ comments : discussed_on
  comments ||--o{ comment_reports : reported_by
```

## Catalogue references

`manga.id` remains the canonical internal UUID for every local foreign key. `source` and `external_id` identify an external record; a partial unique index prevents duplicate materialization. Legacy rows retain their UUID/slug with `source = 'legacy'` and a null external ID until deliberately reconciled.

Normalized metadata includes title/alternative titles, synopsis, creators, format, series status, release year, genres, optional chapter/volume totals, source URL, cover URL, and sync timestamp. Raw provider payloads are not retained.

The trusted server may materialize/update a reference after provider validation. Anonymous and authenticated browser roles may select materialized rows but cannot insert, update, or delete them.

## Tracker

`library_entries` has a composite `(user_id, manga_id)` primary key and these statuses:

- `reading`
- `completed`
- `on_hold`
- `plan_to_read`
- `dropped`

Chapter and volume progress are non-negative numeric values so unknown totals and fractional provider numbering are supported. Completion/started timestamps are maintained consistently.

`progress_chapters_high_water` is internal. A trigger adds only new progress above the prior high-water value to `tracking_statistics.chapters_read_lifetime`. Decreases and entry deletion do not reduce the permanent total or cause the same chapters to be counted twice.

## Ratings and aggregates

`ratings` remains one private 1–5 value per user/manga. Trigger-managed `manga_statistics` stores only NotYourManga aggregates: rating count/average, tracked count, visible comment count, and the retained view count. No provider score is mixed into the local rating.

## Comments and moderation

All comments now require `manga_id`. During migration, chapter-targeted comments are moved to the parent manga and their old chapter number/title are copied into nullable `legacy_chapter_*` columns. IDs, bodies, reports, status, author, timestamps, moderation reason, and audit links remain intact.

Ordinary new comments cannot set legacy or moderation fields. Owners may edit visible comments or mark them deleted. Admin AAL2 may hide, restore, or remove comments through existing audited moderation operations. Comment reports retain deduplication, related-report resolution, reporter ownership, and admin review policies.

## RLS summary

| Data | Read | Write |
| --- | --- | --- |
| Materialized manga/statistics | Public | Trusted server only |
| Library entries | Owner | Owner while community-active |
| Lifetime tracking statistics | Owner | Trigger only |
| Profile-media object pointers | Trusted server only | Trusted server only |
| Ratings | Owner | Owner while community-active |
| Visible comments | Public | Owner/community-active; moderation fields admin AAL2 |
| Reports | Reporter or admin AAL2 | Reporter create; admin AAL2 review |
| Sanctions/audits | Admin AAL2 | Audited admin AAL2 operations |

Suspended/banned users fail closed for comments, reports, ratings, and tracker mutations. Server functions derive the user from the verified session; client-supplied ownership fields are rejected.

## Retired structures

The expansion migration adds and backfills tracker structures while the legacy app remains operable. The application-cutover migration captures final writes, disables legacy access, reparents comments, and switches shared policies/columns. Only the cleanup migration removes `chapters`, `chapter_pages`, `manga_covers`, `bookmarks`, `reading_progress`, `read_chapter_history`, `genres`, and `manga_genres`.

The SQL migration does not delete Cloudflare objects or infrastructure. Any old bucket cleanup is a separately approved manual operation after backups and production verification.

## Account deletion

Deleting an ordinary account removes its profile and user-owned tracker entries, ratings, comments, reports, sanctions, related auth data, and its current avatar/cover R2 objects. Shared materialized manga references remain. Administrators are blocked from self-deletion through the ordinary settings flow.

## Validation

```bash
npx supabase db reset
npm run db:types
npm run db:test
npm run db:lint
```
