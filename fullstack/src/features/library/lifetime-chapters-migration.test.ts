import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const migration = readFileSync(
  join(
    here,
    "../../../../supabase/migrations/20260809090000_persist_read_chapter_history.sql",
  ),
  "utf8",
);

describe("lifetime chapters-read migration", () => {
  it("records each completed chapter once without a removable chapter FK", () => {
    assert.match(migration, /primary key \(user_id, chapter_id\)/i);
    assert.doesNotMatch(migration, /chapter_id uuid[^\n]*references/i);
    assert.match(migration, /on conflict \(user_id, chapter_id\) do nothing/i);
    assert.match(migration, /after insert or update of completed/i);
  });

  it("backfills existing completions and exposes only the user's own count", () => {
    assert.match(migration, /from public\.reading_progress\s+where completed/i);
    assert.match(migration, /enable row level security/i);
    assert.match(migration, /user_id = \(select auth\.uid\(\)\)/i);
    assert.match(migration, /grant select[^;]+to authenticated/i);
  });
});
