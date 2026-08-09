import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const expansion = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../supabase/migrations/20260810090000_tracker_expansion.sql",
  ),
  "utf8",
);
const cleanup = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../supabase/migrations/20260810092000_reader_cleanup.sql",
  ),
  "utf8",
);

describe("lifetime tracker migration", () => {
  it("seeds permanent aggregates before retiring hosted chapter history", () => {
    assert.match(expansion, /create table public\.tracking_statistics/i);
    assert.match(expansion, /from public\.read_chapter_history/i);
    assert.match(cleanup, /drop table public\.read_chapter_history/i);
  });

  it("uses a chapter high-water mark so decreases never reduce or double-count lifetime totals", () => {
    assert.match(expansion, /progress_chapters_high_water/i);
    assert.match(
      expansion,
      /greatest\(new\.progress_chapters_high_water - v_previous_high_water, 0\)/i,
    );
    assert.doesNotMatch(
      expansion,
      /chapters_read_lifetime\s*=\s*chapters_read_lifetime\s*-/i,
    );
  });
});
