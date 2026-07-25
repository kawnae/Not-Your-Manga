import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, "../../../../supabase/migrations");

function readMigration(name: string): string {
  return readFileSync(join(migrationsDir, name), "utf8");
}

describe("Task 7 catalogue migration", () => {
  const sql = readMigration("20260725130000_create_manga_catalogue.sql");

  it("creates core catalogue tables with RLS-ready structure", () => {
    for (const table of [
      "public.manga",
      "public.genres",
      "public.manga_genres",
      "public.chapters",
      "public.manga_covers",
      "public.chapter_pages",
      "public.manga_statistics",
    ]) {
      assert.match(sql, new RegExp(`create table if not exists ${table}`, "i"));
    }
  });

  it("enforces slug format and unique active covers", () => {
    assert.match(sql, /manga_slug_format/i);
    assert.match(sql, /manga_covers_one_active_per_manga_idx/i);
    assert.match(sql, /create_manga_statistics_row/i);
  });

  it("seeds application genres", () => {
    assert.match(sql, /'slice-of-life'/i);
    assert.match(sql, /'sci-fi'/i);
    assert.match(sql, /Slice of Life/);
  });

  it("documents R2 non-cascade behaviour", () => {
    assert.match(sql, /not R2 objects/i);
  });
});

describe("Task 7 community migration", () => {
  const sql = readMigration("20260725130100_create_community_tables.sql");

  it("creates activity tables and comment protections", () => {
    for (const table of [
      "public.ratings",
      "public.bookmarks",
      "public.reading_progress",
      "public.comments",
      "public.comment_reports",
    ]) {
      assert.match(sql, new RegExp(`create table if not exists ${table}`, "i"));
    }
    assert.match(sql, /protect_comment_moderation_fields/i);
    assert.match(sql, /comments_exactly_one_target/i);
  });
});

describe("Task 7 RLS migration", () => {
  const sql = readMigration("20260725130200_catalogue_community_rls.sql");

  it("enables RLS and uses is_admin for catalogue writes", () => {
    assert.match(sql, /enable row level security/i);
    assert.match(sql, /public\.is_admin\(\)/i);
    assert.match(sql, /manga_write_admin/i);
    assert.match(sql, /refresh_manga_rating_stats/i);
  });

  it("keeps reading_progress private from admins by omission", () => {
    assert.doesNotMatch(sql, /reading_progress_select_admin/i);
    assert.match(sql, /reading_progress_select_own/i);
  });

  it("revokes client writes on manga_statistics", () => {
    assert.match(
      sql,
      /revoke all on table public\.manga_statistics from public, anon, authenticated/i,
    );
    assert.match(
      sql,
      /grant select on table public\.manga_statistics to anon, authenticated/i,
    );
  });
});

describe("Admin catalogue RPC migration", () => {
  const sql = readMigration("20260725140000_admin_catalogue_rpcs.sql");

  it("defines security invoker admin RPCs with locked search_path", () => {
    for (const fn of [
      "admin_create_manga_with_genres",
      "admin_update_manga_with_genres",
      "admin_delete_manga_safe",
      "admin_delete_chapter_safe",
    ]) {
      assert.match(sql, new RegExp(`function public\\.${fn}`, "i"));
    }
    assert.match(sql, /security invoker/i);
    assert.match(sql, /set search_path = public/i);
    assert.match(sql, /public\.is_admin\(\)/i);
    assert.match(sql, /media_blocks_deletion/i);
    assert.match(sql, /grant execute[\s\S]*to authenticated/i);
    assert.match(sql, /revoke all on function[\s\S]*from anon/i);
  });
});
