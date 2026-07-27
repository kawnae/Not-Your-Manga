import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../",
);

const SECRET_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "supabase_service_role", pattern: /service_role/i },
  {
    name: "supabase_secret_jwt",
    pattern: /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/,
  },
  { name: "aws_access_key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "r2_secret_env", pattern: /R2_SECRET_ACCESS_KEY\s*=\s*[^'\s"]+/ },
  { name: "turnstile_secret", pattern: /TURNSTILE_SECRET_KEY\s*=\s*[^'\s"]+/ },
  {
    name: "supabase_secret_env",
    pattern: /SUPABASE_SECRET_KEY\s*=\s*(?!your_)[^\s'"]{20,}/,
  },
];

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".wrangler") continue;
      files.push(...(await walk(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

describe("build output secret scan", () => {
  it("finds no secrets or public source maps in .output/public when present", async () => {
    const publicDir = path.join(ROOT, ".output/public");
    try {
      await stat(publicDir);
    } catch {
      if (process.env.REQUIRE_BUILD_OUTPUT === "1") {
        assert.fail(
          ".output/public is missing — run `npm run build` before release checks",
        );
      }
      return;
    }

    const files = await walk(publicDir);
    const maps = files.filter((file) => file.endsWith(".map"));
    assert.equal(
      maps.length,
      0,
      `public source maps found: ${maps.join(", ")}`,
    );

    for (const file of files) {
      if (!/\.(js|css|html|json|txt|map)$/i.test(file)) continue;
      const content = await readFile(file, "utf8");
      for (const { name, pattern } of SECRET_PATTERNS) {
        assert.equal(
          pattern.test(content),
          false,
          `${name} matched in ${path.relative(ROOT, file)}`,
        );
      }
      assert.equal(
        content.includes("TURNSTILE_SECRET"),
        false,
        `TURNSTILE_SECRET leaked in ${path.relative(ROOT, file)}`,
      );
    }
  });
});
