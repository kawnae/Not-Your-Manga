import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "../..");

const FORBIDDEN_IMPORT =
  /from\s+["'][^"']*(manga-data|admin\/fixtures|admin\/upload-service|assets\/covers|assets\/pages)[^"']*["']|import\s+["'][^"']*(manga-data|admin\/fixtures|admin\/upload-service|assets\/covers|assets\/pages)[^"']*["']/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".output") continue;
      walk(path, out);
    } else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) {
      out.push(path);
    }
  }
  return out;
}

describe("no fixture modules in production code", () => {
  it("does not import deleted fixture or demo asset modules", () => {
    const files = walk(srcRoot).filter(
      (file) => !file.endsWith("no-fixtures.test.ts"),
    );
    const importRe =
      /from\s+["'][^"']*(manga-data|admin\/fixtures|admin\/upload-service|assets\/covers|assets\/pages)[^"']*["']|import\s+["'][^"']*(manga-data|admin\/fixtures|admin\/upload-service|assets\/covers|assets\/pages)[^"']*["']/;
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (FORBIDDEN_IMPORT.test(text)) {
        offenders.push(relative(srcRoot, file));
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("demo cover/page asset directories are gone", () => {
    assert.throws(() => readdirSync(join(srcRoot, "assets/covers")));
    assert.throws(() => readdirSync(join(srcRoot, "assets/pages")));
  });
});
