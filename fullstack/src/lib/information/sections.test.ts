import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  FAQ_ITEMS,
  INFORMATION_SECTIONS,
  LEGAL_LAST_UPDATED,
  parseInformationSection,
} from "./sections.ts";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("information sections", () => {
  it("defaults invalid section values to about", () => {
    assert.equal(parseInformationSection(undefined), "about");
    assert.equal(parseInformationSection("cookies"), "about");
    assert.equal(parseInformationSection(""), "about");
  });

  it("accepts every allowed section", () => {
    for (const section of [
      "about",
      "how-it-works",
      "faq",
      "terms",
      "privacy",
    ] as const) {
      assert.equal(parseInformationSection(section), section);
    }
  });

  it("keeps the sidebar order exact", () => {
    assert.deepEqual(
      INFORMATION_SECTIONS.map((section) => section.label),
      ["About", "How it works", "FAQ", "Terms of Service", "Privacy Policy"],
    );
  });

  it("includes FAQ questions and legal last-updated date", () => {
    assert.ok(FAQ_ITEMS.length >= 8);
    assert.match(FAQ_ITEMS[0]?.question ?? "", /What is NotYourManga/);
    assert.equal(LEGAL_LAST_UPDATED, "August 2026");
  });
});

describe("information route contracts", () => {
  const routeSource = readSrc("routes/information.tsx");
  const contentSource = readSrc(
    "components/information/InformationContent.tsx",
  );

  it("uses validated search state and aria-current navigation", () => {
    assert.match(routeSource, /parseInformationSection/);
    assert.match(routeSource, /validateSearch/);
    assert.match(contentSource, /aria-current/);
    assert.match(contentSource, /aria-label="Information sections"/);
  });

  it("does not create standalone legal routes", () => {
    assert.doesNotMatch(routeSource, /\/terms/);
    assert.doesNotMatch(routeSource, /\/privacy/);
    assert.doesNotMatch(contentSource, /to: "\/cookies"/);
    assert.doesNotMatch(contentSource, /to: "\/copyright"/);
  });

  it("renders only the selected section", () => {
    assert.match(contentSource, /section === "about"/);
    assert.match(contentSource, /section === "how-it-works"/);
    assert.match(contentSource, /section === "faq"/);
    assert.match(contentSource, /section === "terms"/);
    assert.match(contentSource, /return <PrivacyContent/);
  });
});
