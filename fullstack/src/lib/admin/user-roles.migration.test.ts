import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const migrationPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../supabase/migrations/20260725120000_create_user_roles.sql",
);

describe("user_roles migration", () => {
  const sql = readFileSync(migrationPath, "utf8");

  it("enables RLS and restricts authenticated users to select own rows", () => {
    assert.match(sql, /enable row level security/i);
    assert.match(sql, /force row level security/i);
    assert.match(
      sql,
      /grant select on table public\.user_roles to authenticated/i,
    );
    assert.match(sql, /user_id = \(select auth\.uid\(\)\)/);
    assert.doesNotMatch(sql, /for insert/i);
    assert.doesNotMatch(sql, /for update/i);
    assert.doesNotMatch(sql, /for delete/i);
  });

  it("denies anonymous access and locks down is_admin", () => {
    assert.match(sql, /revoke all on table public\.user_roles from anon/i);
    assert.match(sql, /create or replace function public\.is_admin\(\)/i);
    assert.match(sql, /where user_id = auth\.uid\(\)/);
    assert.match(
      sql,
      /grant execute on function public\.is_admin\(\) to authenticated/i,
    );
    assert.doesNotMatch(sql, /is_admin\(\s*uuid/i);
  });
});
