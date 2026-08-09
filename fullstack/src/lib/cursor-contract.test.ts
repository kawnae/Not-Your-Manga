import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("site cursor contract", () => {
  const styles = readSrc("styles.css");
  const libraryList = readSrc("components/library/LibraryListTab.tsx");

  it("keeps interactive descendants on the pointer cursor", () => {
    assert.match(styles, /\[role="menuitem"\]/);
    assert.match(styles, /\[role="option"\]/);
    assert.match(styles, /\[role="tab"\]/);
    assert.match(styles, /cursor: pointer !important/);
  });

  it("preserves text and disabled cursor semantics", () => {
    assert.match(styles, /\[contenteditable="true"\]/);
    assert.match(styles, /cursor: text !important/);
    assert.match(styles, /cursor: not-allowed !important/);
  });

  it("lifts library card visuals without moving the link hitbox", () => {
    assert.match(
      libraryList,
      /group-hover:-translate-y-1 group-focus-within:-translate-y-1/,
    );
    assert.doesNotMatch(
      libraryList,
      /className="[^"]*hover:-translate-y-1[^"]*focus-visible:outline-none/,
    );
  });
});
