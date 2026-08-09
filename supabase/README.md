# Supabase

Versioned PostgreSQL migrations and pgTAP tests for the NotYourManga tracker.

Do not store secrets, production user IDs, raw provider payloads, or image binaries in this directory. Never push migrations to a linked remote project without an explicit production operation request.

## Local workflow

```bash
npx supabase start
npx supabase db reset
npm run db:types
npm run db:test
npm run db:lint
```

`db reset` applies the complete historical chain and all three tracker-transition stages. `db:types` writes `fullstack/src/types/database.generated.ts`; do not edit that generated file manually.

## Tracker migration

The forward-only transition is split into:

- `20260810090000_tracker_expansion.sql`: additive schema and legacy backfill;
- `20260810090500_profile_media_expansion.sql`: private profile R2 pointers;
- `20260810091000_tracker_application_cutover.sql`: final backfill and app contract switch;
- `20260810092000_reader_cleanup.sql`: post-acceptance legacy table cleanup.

Historical migrations are retained so existing databases and clean resets converge on the same schema.

The migration:

- retains existing `manga.id` UUIDs and slugs;
- changes `manga` into a lightweight normalized provider-reference table;
- adds `(source, external_id)` uniqueness without fuzzy reconciliation;
- creates `library_entries` for five statuses and manual chapter/volume progress;
- creates private `tracking_statistics` lifetime aggregates;
- migrates bookmarks and useful manga-level reading progress;
- seeds permanent chapter counts from completed legacy chapter history;
- reparents chapter comments to their manga while retaining chapter number/title context;
- preserves ratings, reports, moderation state, account enforcement, and audit records;
- removes reader, chapter/page, genre-join, media metadata, publishing, and upload structures;
- replaces bookmark/published-chapter statistics with `tracked_count`;
- replaces publication-aware policies with tracker/community RLS.

Legacy manga remain `source = 'legacy'` with `external_id = null`. They must be reconciled deliberately after a production provider is approved. The migration never guesses provider identity by title.

## Current data ownership

| Table | Purpose | Visibility/mutation |
| --- | --- | --- |
| `manga` | Locally relevant normalized provider reference | Public read; trusted server materialization only |
| `manga_statistics` | Local rating/tracked/comment aggregates | Public read; trigger-managed |
| `library_entries` | Status and manual progress | Owner only; community-active mutations |
| `tracking_statistics` | Permanent lifetime chapters | Owner read; trigger-managed |
| `ratings` | Local 1–5 rating per user/manga | Owner only; community-active mutations |
| `comments` | Manga-level community comments | Visible public; owner/admin mutation rules |
| `comment_reports` | Abuse reports | Reporter/admin read; community-active create; admin review |
| `profile_media` | Private avatar/cover R2 pointers | Trusted server only |
| moderation tables | Suspensions, bans, audit records | Admin AAL2 |

Database triggers maintain `tracked_count`, rating aggregates, visible-comment counts, timestamps, and chapter high-water totals. Lowering progress or deleting a library entry cannot reduce `chapters_read_lifetime`.

## Authentication and administrators

Supabase Auth inserts seed `profiles` through the hardened auth trigger. Admin roles are trusted database records in `user_roles`, assigned by reviewed operations using the Auth UUID. Browser metadata never grants admin access. Administrative functions require verified admin role and AAL2.

Example manual role grant (placeholder only):

```sql
insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-000000000000'::uuid, 'admin')
on conflict (user_id, role) do nothing;
```

## Tests

`supabase/tests/database/` covers:

- tracker schema and removed reader tables;
- ownership/RLS and browser materialization denial;
- permanent lifetime-progress semantics;
- local aggregates;
- preserved comment reporting, related-report resolution, moderation, sanctions, and audits;
- profile function hardening and username-only profiles.

See [database-schema.md](../docs/database-schema.md) for the current ER model.
