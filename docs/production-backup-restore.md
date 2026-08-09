# Production backup and restoration

## Scope

The current product’s durable state is Supabase PostgreSQL/Auth, user profile images in Cloudflare R2, and Cloudflare Worker configuration/secrets. Manga covers are external-provider references; the application stores no manga content in R2.

Back up and verify restoration for:

- Auth users/factors and public profiles
- materialized manga references and local aggregate statistics
- library entries and permanent lifetime statistics
- local ratings, comments, reports, sanctions, roles, and moderation audit records
- reviewed Worker variables/secrets and provider configuration (stored in the secret manager, never in backup docs)
- the `profiles/` R2 namespace and corresponding private `profile_media` pointers

## Before the tracker migration

1. Take a database backup and record its verification/retention location.
2. Review row counts for manga, bookmarks, reading progress/history, ratings, comments, and reports.
3. Export an inventory of the legacy Cloudflare bucket separately if it exists.
4. Do not delete that bucket or objects during the code/database migration.

The forward migration preserves UUIDs, migrates tracker progress, reparents chapter comments, and then removes reader/media tables. A database restore to a pre-migration backup also requires the matching pre-migration application version.

## Restore procedure

1. Declare the incident and select a known-good database backup.
2. Restore into an isolated environment first.
3. Run integrity checks for profiles, manga identity uniqueness, library ownership, lifetime totals, ratings, comment/report foreign keys, sanctions, and audit rows.
4. Regenerate/compare Supabase types and run pgTAP against the restored schema.
5. Configure a compatible application version and approved provider adapter.
6. Smoke-test auth, discovery, tracker persistence, ratings, comments, moderation, and account deletion.
7. Promote only through the reviewed production release process.

## Old R2 infrastructure

Legacy R2 objects are outside the current application’s restore path. Retain them according to legal/backup policy until the migration is verified. Deleting a real bucket or objects is a separate, explicitly approved infrastructure operation—not a SQL migration, deploy, or automated cleanup step.
