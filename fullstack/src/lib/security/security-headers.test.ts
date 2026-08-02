import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildContentSecurityPolicy,
  cspHasUnsafeEval,
  cspHasUnsafeInlineScript,
} from "./csp.server.ts";
import { matchCsrfOrigin } from "./csrf.server.ts";
import { redactUrl, sanitizeLogFields } from "./logger.server.ts";
import { escapeHtmlText, rejectUnsafeUrl } from "./safe-url.ts";
import {
  getCspMode,
  getTrustedCsrfOrigins,
  isDevelopmentRuntime,
  isProductionRuntime,
} from "./security-config.server.ts";
import {
  buildSecurityHeaders,
  PERMISSIONS_POLICY,
  resolveCspDevelopment,
} from "./security-headers.server.ts";
import { verifyTurnstileToken } from "./turnstile.server.ts";

function sampleNonce(): string {
  return Buffer.from("0123456789abcdef").toString("base64");
}

function assertProductionCspShape(value: string, nonce: string) {
  assert.equal(cspHasUnsafeEval(value), false);
  assert.equal(cspHasUnsafeInlineScript(value), false);
  assert.equal(/localhost|127\.0\.0\.1/i.test(value), false);
  assert.equal(/(?:^|;)\s*connect-src[^;]*\bws:/i.test(value), false);
  assert.equal(/(?:^|;)\s*connect-src[^;]*\bwss:/i.test(value), false);
  assert.equal(/(?:^|;)\s*img-src[^;]*\bhttps:/i.test(value), false);
  assert.match(value, new RegExp(`'nonce-${nonce.replace(/[+/=]/g, "\\$&")}'`));
  assert.match(value, /script-src[^;]*'strict-dynamic'/);
  assert.match(value, /https:\/\/challenges\.cloudflare\.com/);
  assert.match(value, /upgrade-insecure-requests/);
}

describe("CSP", () => {
  it("builds report-only production policy without unsafe-eval or unsafe-inline scripts", () => {
    const nonce = sampleNonce();
    const csp = buildContentSecurityPolicy({
      mode: "report-only",
      nonce,
      development: false,
      supabaseOrigin: "https://example.supabase.co",
      r2S3Origin: "https://abc.r2.cloudflarestorage.com",
      includeTurnstile: true,
      includeGoogleFonts: true,
    });

    assert.equal(csp.headerName, "Content-Security-Policy-Report-Only");
    assertProductionCspShape(csp.value, nonce);
    assert.match(csp.value, /frame-ancestors 'none'/);
    assert.match(csp.value, /https:\/\/example\.supabase\.co/);
    assert.match(csp.value, /https:\/\/abc\.r2\.cloudflarestorage\.com/);
  });

  it("builds enforce mode header name", () => {
    const csp = buildContentSecurityPolicy({
      mode: "enforce",
      nonce: sampleNonce(),
      development: false,
      supabaseOrigin: null,
      r2S3Origin: null,
      includeTurnstile: false,
      includeGoogleFonts: false,
    });
    assert.equal(csp.headerName, "Content-Security-Policy");
  });

  it("keeps unsafe-eval only in the documented development policy", () => {
    const csp = buildContentSecurityPolicy({
      mode: "report-only",
      nonce: sampleNonce(),
      development: true,
      supabaseOrigin: null,
      r2S3Origin: null,
      includeTurnstile: true,
      includeGoogleFonts: true,
    });
    assert.equal(cspHasUnsafeEval(csp.value), true);
    assert.match(csp.value, /localhost|127\.0\.0\.1|ws:/);
  });

  it("keeps development and production policies distinct", () => {
    const nonce = sampleNonce();
    const prod = buildContentSecurityPolicy({
      mode: "report-only",
      nonce,
      development: false,
      supabaseOrigin: "https://example.supabase.co",
      r2S3Origin: "https://abc.r2.cloudflarestorage.com",
      includeTurnstile: true,
      includeGoogleFonts: true,
    });
    const dev = buildContentSecurityPolicy({
      mode: "report-only",
      nonce,
      development: true,
      supabaseOrigin: "https://example.supabase.co",
      r2S3Origin: "https://abc.r2.cloudflarestorage.com",
      includeTurnstile: true,
      includeGoogleFonts: true,
    });
    assert.notEqual(prod.value, dev.value);
    assertProductionCspShape(prod.value, nonce);
    assert.equal(cspHasUnsafeEval(dev.value), true);
  });

  it("validates CSP_MODE and fails closed on invalid values", () => {
    assert.equal(getCspMode({}), "report-only");
    assert.equal(getCspMode({ CSP_MODE: "enforce" }), "enforce");
    assert.throws(() => getCspMode({ CSP_MODE: "loose" }));
  });
});

describe("CSP runtime detection", () => {
  it("does not treat missing NODE_ENV as development (Worker-shaped env)", () => {
    assert.equal(
      isDevelopmentRuntime({
        APP_URL: "https://app.notyourmanga.workers.dev",
        R2_ACCOUNT_ID: "abc",
        CSP_MODE: "report-only",
      }),
      false,
    );
    assert.equal(
      isProductionRuntime({
        APP_URL: "https://app.notyourmanga.workers.dev",
      }),
      true,
    );
  });

  it("does not treat empty env as development", () => {
    assert.equal(isDevelopmentRuntime({}), false);
    assert.equal(isProductionRuntime({}), true);
  });

  it("selects development only with explicit local signals", () => {
    assert.equal(isDevelopmentRuntime({ NODE_ENV: "development" }), true);
    assert.equal(
      isDevelopmentRuntime({ APP_URL: "http://localhost:8080" }),
      true,
    );
    assert.equal(isDevelopmentRuntime({ NODE_ENV: "production" }), false);
    // Vite/Nitro often sets NODE_ENV=production during local SSR — localhost wins.
    assert.equal(
      isDevelopmentRuntime({
        NODE_ENV: "production",
        APP_URL: "http://localhost:8080",
      }),
      true,
    );
  });

  it("refuses development CSP when production is forced even if development=true", () => {
    assert.equal(
      resolveCspDevelopment({ production: true, development: true }),
      false,
    );
  });

  it("buildSecurityHeaders uses production CSP for Worker-shaped env defaults", () => {
    const previousAppUrl = process.env.APP_URL;
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.APP_URL = "https://app.notyourmanga.workers.dev";
    delete process.env.NODE_ENV;

    try {
      const nonce = sampleNonce();
      const headers = buildSecurityHeaders({
        kind: "document",
        nonce,
        isHttps: true,
        cspMode: "report-only",
        supabaseOrigin: "https://example.supabase.co",
        r2S3Origin: "https://abc.r2.cloudflarestorage.com",
      });
      const value = headers["Content-Security-Policy-Report-Only"];
      assert.ok(value);
      assertProductionCspShape(value, nonce);
      assert.match(headers["Strict-Transport-Security"] ?? "", /max-age=/);
    } finally {
      if (previousAppUrl === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = previousAppUrl;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }
  });
});

describe("security headers", () => {
  it("includes clickjacking, nosniff, referrer, permissions, and COOP", () => {
    const headers = buildSecurityHeaders({
      kind: "document",
      nonce: sampleNonce(),
      isHttps: true,
      production: true,
      development: false,
      cspMode: "report-only",
      supabaseOrigin: "https://example.supabase.co",
      r2S3Origin: null,
    });

    assert.equal(headers["X-Frame-Options"], "DENY");
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
    assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(
      headers["Cross-Origin-Opener-Policy"],
      "same-origin-allow-popups",
    );
    assert.equal(headers["Permissions-Policy"], PERMISSIONS_POLICY);
    assert.match(
      headers["Strict-Transport-Security"] ?? "",
      /max-age=31536000/,
    );
    assert.ok(headers["Content-Security-Policy-Report-Only"]);
  });

  it("omits HSTS on non-HTTPS", () => {
    const headers = buildSecurityHeaders({
      kind: "document",
      nonce: sampleNonce(),
      isHttps: false,
      production: true,
      development: false,
      cspMode: "enforce",
      supabaseOrigin: null,
      r2S3Origin: null,
    });
    assert.equal(headers["Strict-Transport-Security"], undefined);
  });
});

describe("CSRF origin matching", () => {
  it("accepts trusted origins and rejects evil / protocol-relative / null", () => {
    const trusted = ["https://app.notyourmanga.workers.dev"];
    assert.equal(
      matchCsrfOrigin("https://app.notyourmanga.workers.dev", trusted),
      true,
    );
    assert.equal(matchCsrfOrigin("https://evil.example", trusted), false);
    assert.equal(matchCsrfOrigin("null", trusted), false);
    assert.equal(matchCsrfOrigin("//evil.example", trusted), false);
  });

  it("includes localhost only in development trusted list", () => {
    const prod = getTrustedCsrfOrigins({
      NODE_ENV: "production",
      APP_URL: "https://app.notyourmanga.workers.dev",
    });
    assert.ok(prod.includes("https://app.notyourmanga.workers.dev"));
    assert.equal(prod.includes("http://localhost:8080"), false);

    const dev = getTrustedCsrfOrigins({
      NODE_ENV: "development",
      APP_URL: "http://localhost:8080",
    });
    assert.ok(dev.includes("http://localhost:8080"));
  });
});

describe("XSS / unsafe URL helpers", () => {
  it("escapes HTML payloads as inert text", () => {
    const payloads = [
      "<script>alert(1)</script>",
      "<img src=x onerror=alert(1)>",
      "</script><script>alert(1)</script>",
      "javascript:alert(1)",
    ];
    for (const payload of payloads) {
      const escaped = escapeHtmlText(payload);
      assert.equal(escaped.includes("<"), false);
      assert.equal(escaped.includes(">"), false);
      assert.match(escaped, /&lt;|&gt;|javascript:/);
    }
  });

  it("rejects javascript: and data: URLs", () => {
    assert.equal(rejectUnsafeUrl("javascript:alert(1)"), null);
    assert.equal(rejectUnsafeUrl("data:text/html,hi"), null);
    assert.equal(rejectUnsafeUrl("//evil.com"), null);
    assert.equal(rejectUnsafeUrl("/media/covers/abc"), "/media/covers/abc");
  });
});

describe("safe logging", () => {
  it("redacts tokens, emails, cookies, and signed URLs", () => {
    const sanitized = sanitizeLogFields({
      event: "test",
      email: "ada@example.com",
      authorization: "Bearer secret",
      cookie: "sb=1",
      token: "turnstile-token",
      url: "https://x.r2.cloudflarestorage.com/b/k?X-Amz-Signature=abc",
      count: 2,
    });
    assert.equal(sanitized.email, "[REDACTED]");
    assert.equal(sanitized.authorization, "[REDACTED]");
    assert.equal(sanitized.cookie, "[REDACTED]");
    assert.equal(sanitized.token, "[REDACTED]");
    assert.match(String(sanitized.url), /REDACTED|r2/);
    assert.equal(sanitized.count, 2);
    assert.equal(
      redactUrl("/auth/callback?code=abc123&next=/library").includes("abc123"),
      false,
    );
  });
});

describe("Turnstile verification", () => {
  it("fails closed on missing token", async () => {
    await assert.rejects(
      () =>
        verifyTurnstileToken({
          token: "",
          action: "user_sign_in",
          env: {
            NODE_ENV: "production",
            TURNSTILE_SECRET_KEY: "secret",
            APP_URL: "https://app.notyourmanga.workers.dev",
          },
        }),
      /TurnstileError|Verification/,
    );
  });

  it("accepts the local bypass token only with TURNSTILE_USE_TEST_KEYS in development", async () => {
    const { TURNSTILE_LOCAL_DEV_BYPASS_TOKEN } =
      await import("./turnstile.schemas.ts");

    await verifyTurnstileToken({
      token: TURNSTILE_LOCAL_DEV_BYPASS_TOKEN,
      action: "user_sign_in",
      env: {
        NODE_ENV: "development",
        APP_URL: "http://localhost:8080",
        TURNSTILE_USE_TEST_KEYS: "1",
      },
    });

    await assert.rejects(() =>
      verifyTurnstileToken({
        token: TURNSTILE_LOCAL_DEV_BYPASS_TOKEN,
        action: "user_sign_in",
        env: {
          NODE_ENV: "production",
          APP_URL: "https://app.notyourmanga.workers.dev",
          TURNSTILE_USE_TEST_KEYS: "1",
          TURNSTILE_SECRET_KEY: "secret",
        },
      }),
    );
  });

  it("validates action and hostname from siteverify", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: true,
          action: "user_sign_in",
          hostname: "app.notyourmanga.workers.dev",
        }),
        { status: 200 },
      );

    await verifyTurnstileToken({
      token: "ok-token",
      action: "user_sign_in",
      fetchImpl,
      env: {
        NODE_ENV: "production",
        TURNSTILE_SECRET_KEY: "secret",
        APP_URL: "https://app.notyourmanga.workers.dev",
      },
    });

    await assert.rejects(() =>
      verifyTurnstileToken({
        token: "ok-token",
        action: "sign_up",
        fetchImpl,
        env: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "secret",
          APP_URL: "https://app.notyourmanga.workers.dev",
        },
      }),
    );
  });

  it("rejects hostname mismatch and provider errors", async () => {
    await assert.rejects(() =>
      verifyTurnstileToken({
        token: "ok-token",
        action: "user_sign_in",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              success: true,
              action: "user_sign_in",
              hostname: "evil.example",
            }),
            { status: 200 },
          ),
        env: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "secret",
          APP_URL: "https://app.notyourmanga.workers.dev",
        },
      }),
    );

    await assert.rejects(() =>
      verifyTurnstileToken({
        token: "ok-token",
        action: "user_sign_in",
        fetchImpl: async () => new Response("nope", { status: 500 }),
        env: {
          NODE_ENV: "production",
          TURNSTILE_SECRET_KEY: "secret",
          APP_URL: "https://app.notyourmanga.workers.dev",
        },
      }),
    );
  });
});
