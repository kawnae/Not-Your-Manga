import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  escapeXml,
  getProductionAppUrl,
  toAbsolutePublicUrl,
} from "./public-url.ts";

describe("seo public url helpers", () => {
  it("escapes XML special characters", () => {
    assert.equal(
      escapeXml(`A & B <C> "D" 'E'`),
      "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;",
    );
  });

  it("uses the production Workers origin for sitemap and robots", () => {
    assert.equal(getProductionAppUrl(), "https://app.notyourmanga.workers.dev");
  });

  it("builds absolute public paths", () => {
    assert.match(
      toAbsolutePublicUrl("/manga/test"),
      /^https?:\/\/.+\/manga\/test$/,
    );
  });
});
