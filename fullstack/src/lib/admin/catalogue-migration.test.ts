import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const expansion = readFileSync(
  join(
    here,
    "../../../../supabase/migrations/20260810090000_tracker_expansion.sql",
  ),
  "utf8",
);
const cutover = readFileSync(
  join(
    here,
    "../../../../supabase/migrations/20260810091000_tracker_application_cutover.sql",
  ),
  "utf8",
);
const cleanup = readFileSync(
  join(
    here,
    "../../../../supabase/migrations/20260810092000_reader_cleanup.sql",
  ),
  "utf8",
);

describe("reader-to-tracker forward migration", () => {
  it("adds normalized provider identity without replacing internal UUIDs", () => {
    assert.match(expansion, /add column source text/);
    assert.match(expansion, /add column external_id text/);
    assert.match(expansion, /manga_source_external_id_unique/);
    assert.doesNotMatch(expansion, /update public\.manga[\s\S]*set id\s*=/);
  });

  it("creates real five-status tracker and permanent lifetime aggregates", () => {
    assert.match(expansion, /create table public\.library_entries/);
    for (const status of [
      "reading",
      "completed",
      "on_hold",
      "plan_to_read",
      "dropped",
    ]) {
      assert.match(expansion, new RegExp(`'${status}'`));
    }
    assert.match(expansion, /progress_chapters_high_water/);
    assert.match(expansion, /create table public\.tracking_statistics/);
  });

  it("preserves tracker and chapter-comment data before retiring dependencies", () => {
    const migrateEntries = expansion.indexOf(
      "insert into public.library_entries",
    );
    const migrateComments = expansion.indexOf("update public.comments cm");
    assert.ok(migrateEntries >= 0);
    assert.ok(migrateComments >= 0);
    assert.doesNotMatch(expansion, /drop table public\.reading_progress/);
    assert.match(expansion, /legacy_chapter_number/);
    assert.match(expansion, /legacy_chapter_title/);
    assert.match(
      cutover,
      /captures final legacy writes|Rebuild the backfill once/i,
    );
  });

  it("retires publishing, reader, media, and upload infrastructure explicitly", () => {
    for (const table of [
      "reading_progress",
      "read_chapter_history",
      "bookmarks",
      "chapter_pages",
      "manga_covers",
      "chapters",
    ]) {
      assert.match(cleanup, new RegExp(`drop table public\\.${table}`));
    }
    assert.match(cutover, /drop column publication_status/);
    assert.match(cutover, /admin_reserve_cover_upload/);
  });

  it("replaces reader-era RLS with owner and community-active tracker policies", () => {
    assert.match(expansion, /library_entries_select_own/);
    assert.match(expansion, /library_entries_insert_own_active/);
    assert.match(expansion, /tracking_statistics_select_own/);
    assert.match(cutover, /ratings_insert_own_active/);
    assert.match(cutover, /comments_insert_own_active/);
  });
});
