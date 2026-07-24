import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyResponseHeaderMap,
  buildPrivateNoStoreHeaderUpdates,
  mergeVaryHeader,
  shouldProtectSessionResponse,
} from "./cache-headers.ts";
import { writeCookiesToResponse } from "./cookie-adapter.ts";

describe("mergeVaryHeader", () => {
  it("appends required tokens without overwriting existing Vary values", () => {
    assert.equal(
      mergeVaryHeader("Accept-Encoding", ["Cookie", "Authorization"]),
      "Accept-Encoding, Cookie, Authorization",
    );
    assert.equal(
      mergeVaryHeader("Cookie", ["Cookie", "Authorization"]),
      "Cookie, Authorization",
    );
  });
});

describe("applyResponseHeaderMap", () => {
  it("forwards Supabase cache headers and merges Vary", () => {
    const headers = new Map<string, string>([["Vary", "Accept-Encoding"]]);
    applyResponseHeaderMap(
      {
        "Cache-Control":
          "private, no-cache, no-store, must-revalidate, max-age=0",
        Expires: "0",
        Pragma: "no-cache",
        Vary: "Cookie",
      },
      (name, value) => {
        headers.set(name.toLowerCase() === "vary" ? "Vary" : name, value);
      },
      (name) => headers.get(name) ?? headers.get(name.toLowerCase()),
    );

    assert.equal(
      headers.get("Cache-Control"),
      "private, no-cache, no-store, must-revalidate, max-age=0",
    );
    assert.equal(headers.get("Expires"), "0");
    assert.equal(headers.get("Pragma"), "no-cache");
    assert.equal(headers.get("Vary"), "Accept-Encoding, Cookie");
  });
});

describe("buildPrivateNoStoreHeaderUpdates", () => {
  it("sets private no-store and Vary Cookie, Authorization", () => {
    const updates = buildPrivateNoStoreHeaderUpdates(() => "Accept-Encoding");
    assert.match(updates["Cache-Control"], /no-store/);
    assert.equal(updates.Pragma, "no-cache");
    assert.equal(updates.Expires, "0");
    assert.equal(updates.Vary, "Accept-Encoding, Cookie, Authorization");
  });
});

describe("writeCookiesToResponse", () => {
  it("preserves every cookie option from setAll", () => {
    const written: Array<{
      name: string;
      value: string;
      options: Record<string, unknown>;
    }> = [];

    const options = {
      path: "/",
      maxAge: 3600,
      expires: new Date("2030-01-01T00:00:00.000Z"),
      sameSite: "lax" as const,
      secure: true,
      httpOnly: false,
      domain: undefined,
    };

    writeCookiesToResponse(
      [{ name: "sb-access-token", value: "tok", options }],
      (name, value, opts) => {
        written.push({ name, value, options: { ...opts } });
      },
    );

    assert.equal(written.length, 1);
    assert.equal(written[0]?.name, "sb-access-token");
    assert.equal(written[0]?.value, "tok");
    assert.deepEqual(written[0]?.options, options);
  });

  it("writes cookie clearances used by logout (empty value / maxAge 0)", () => {
    const written: Array<{ name: string; value: string; maxAge?: number }> = [];

    writeCookiesToResponse(
      [
        {
          name: "sb-refresh-token",
          value: "",
          options: { path: "/", maxAge: 0, sameSite: "lax" },
        },
      ],
      (name, value, options) => {
        written.push({ name, value, maxAge: options.maxAge });
      },
    );

    assert.equal(written[0]?.value, "");
    assert.equal(written[0]?.maxAge, 0);
  });
});

describe("shouldProtectSessionResponse", () => {
  it("protects documents and server functions, not public assets", () => {
    assert.equal(
      shouldProtectSessionResponse({
        pathname: "/library",
        handlerType: "router",
      }),
      true,
    );
    assert.equal(
      shouldProtectSessionResponse({
        pathname: "/_serverFn/abc",
        handlerType: "serverFn",
      }),
      true,
    );
    assert.equal(
      shouldProtectSessionResponse({
        pathname: "/assets/app.js",
        handlerType: "router",
      }),
      false,
    );
    assert.equal(
      shouldProtectSessionResponse({
        pathname: "/favicon.ico",
        handlerType: "router",
      }),
      false,
    );
  });
});
