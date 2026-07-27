import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EXPECTED_PRODUCTION_APP_URL,
  TURNSTILE_TEST_SECRET_KEY,
  TURNSTILE_TEST_SITE_KEY,
  formatProductionConfigReport,
  validateProductionConfig,
} from "./production-config.server.ts";

const baseProductionEnv = {
  APP_URL: EXPECTED_PRODUCTION_APP_URL,
  VITE_SUPABASE_URL: "https://exampleproject.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
  SUPABASE_SECRET_KEY: "sb_secret_example",
  VITE_TURNSTILE_SITE_KEY: "0x4AAAAAADexample",
  TURNSTILE_SITE_KEY: "0x4AAAAAADexample",
  TURNSTILE_SECRET_KEY: "0x4AAAAAADsecret",
  TURNSTILE_HOSTNAMES: "app.notyourmanga.workers.dev",
  R2_ACCOUNT_ID: "ddba740d51f8c72e75640e937e74bb72",
  R2_BUCKET_NAME: "not-your-manga-media",
  R2_ACCESS_KEY_ID: "access_example",
  R2_SECRET_ACCESS_KEY: "secret_example",
  CSP_MODE: "enforce",
  NODE_ENV: "production",
} as const;

function check(name: string, env: Record<string, string | undefined>) {
  const result = validateProductionConfig(env);
  const item = result.find((entry) => entry.name === name);
  assert.ok(item, `missing check ${name}`);
  return item;
}

function assertReportHasNoSecrets(report: string) {
  assert.equal(report.includes("sb_secret_example"), false);
  assert.equal(report.includes("secret_example"), false);
  assert.equal(report.includes("0x4AAAAAADsecret"), false);
  assert.equal(report.includes("access_example"), false);
  assert.equal(report.includes("sb_publishable_example"), false);
}

describe("production configuration validator", () => {
  it("passes with a complete safe production configuration", () => {
    const checks = validateProductionConfig({ ...baseProductionEnv });
    const failed = checks.filter((entry) => !entry.ok);
    assert.deepEqual(failed, []);
  });

  it("rejects missing APP_URL", () => {
    const item = check("APP_URL", {
      ...baseProductionEnv,
      APP_URL: undefined,
    });
    assert.equal(item.ok, false);
  });

  it("rejects HTTP instead of HTTPS", () => {
    const item = check("APP_URL_HTTPS", {
      ...baseProductionEnv,
      APP_URL: "http://app.notyourmanga.workers.dev",
    });
    assert.equal(item.ok, false);
  });

  it("rejects localhost APP_URL", () => {
    const item = check("APP_URL_NOT_LOCALHOST", {
      ...baseProductionEnv,
      APP_URL: "http://localhost:8080",
    });
    assert.equal(item.ok, false);
  });

  it("rejects APP_URL with path, query, fragment, username, or password", () => {
    assert.equal(
      check("APP_URL_NO_PATH", {
        ...baseProductionEnv,
        APP_URL: `${EXPECTED_PRODUCTION_APP_URL}/admin`,
      }).ok,
      false,
    );
    assert.equal(
      check("APP_URL_NO_PATH", {
        ...baseProductionEnv,
        APP_URL: `${EXPECTED_PRODUCTION_APP_URL}?x=1`,
      }).ok,
      false,
    );
    assert.equal(
      check("APP_URL_NO_PATH", {
        ...baseProductionEnv,
        APP_URL: `${EXPECTED_PRODUCTION_APP_URL}#frag`,
      }).ok,
      false,
    );
    assert.equal(
      check("APP_URL_NO_PATH", {
        ...baseProductionEnv,
        APP_URL: "https://user:pass@app.notyourmanga.workers.dev",
      }).ok,
      false,
    );
  });

  it("rejects trailing slash APP_URL", () => {
    const item = check("APP_URL_NO_TRAILING_SLASH", {
      ...baseProductionEnv,
      APP_URL: `${EXPECTED_PRODUCTION_APP_URL}/`,
    });
    assert.equal(item.ok, false);
  });

  it("rejects incorrect production hostname", () => {
    const item = check("APP_URL_EXPECTED_ORIGIN", {
      ...baseProductionEnv,
      APP_URL: "https://evil.example.com",
    });
    assert.equal(item.ok, false);
  });

  it("rejects missing Supabase publishable key", () => {
    const item = check("VITE_SUPABASE_PUBLISHABLE_KEY", {
      ...baseProductionEnv,
      VITE_SUPABASE_PUBLISHABLE_KEY: undefined,
    });
    assert.equal(item.ok, false);
  });

  it("rejects missing Supabase server secret", () => {
    const item = check("SUPABASE_SECRET_KEY", {
      ...baseProductionEnv,
      SUPABASE_SECRET_KEY: undefined,
    });
    assert.equal(item.ok, false);
  });

  it("rejects missing Turnstile secret", () => {
    const item = check("TURNSTILE_SECRET_KEY", {
      ...baseProductionEnv,
      TURNSTILE_SECRET_KEY: undefined,
    });
    assert.equal(item.ok, false);
  });

  it("rejects Turnstile test keys in production", () => {
    const site = check("TURNSTILE_NOT_TEST_SITE_KEY", {
      ...baseProductionEnv,
      VITE_TURNSTILE_SITE_KEY: TURNSTILE_TEST_SITE_KEY,
      TURNSTILE_SITE_KEY: TURNSTILE_TEST_SITE_KEY,
    });
    const secret = check("TURNSTILE_NOT_TEST_SECRET", {
      ...baseProductionEnv,
      TURNSTILE_SECRET_KEY: TURNSTILE_TEST_SECRET_KEY,
    });
    assert.equal(site.ok, false);
    assert.equal(secret.ok, false);
  });

  it("rejects TURNSTILE_USE_TEST_KEYS=true", () => {
    const item = check("TURNSTILE_USE_TEST_KEYS", {
      ...baseProductionEnv,
      TURNSTILE_USE_TEST_KEYS: "true",
    });
    assert.equal(item.ok, false);
  });

  it("rejects localhost inside production Turnstile hostnames", () => {
    const item = check("TURNSTILE_HOSTNAMES_NO_LOCALHOST", {
      ...baseProductionEnv,
      TURNSTILE_HOSTNAMES: "app.notyourmanga.workers.dev,localhost",
    });
    assert.equal(item.ok, false);
  });

  it("rejects missing R2 credentials", () => {
    assert.equal(
      check("R2_ACCESS_KEY_ID", {
        ...baseProductionEnv,
        R2_ACCESS_KEY_ID: undefined,
      }).ok,
      false,
    );
    assert.equal(
      check("R2_SECRET_ACCESS_KEY", {
        ...baseProductionEnv,
        R2_SECRET_ACCESS_KEY: undefined,
      }).ok,
      false,
    );
  });

  it("rejects incorrect R2 bucket name", () => {
    const item = check("R2_BUCKET_NAME", {
      ...baseProductionEnv,
      R2_BUCKET_NAME: "wrong-bucket",
    });
    assert.equal(item.ok, false);
  });

  it("rejects CSP_MODE other than enforce", () => {
    const item = check("CSP_MODE", {
      ...baseProductionEnv,
      CSP_MODE: "report-only",
    });
    assert.equal(item.ok, false);
  });

  it("rejects VITE_ prefixed Supabase secret", () => {
    const item = check("SUPABASE_SECRET_NOT_PUBLIC", {
      ...baseProductionEnv,
      VITE_SUPABASE_SECRET_KEY: "leak",
    });
    assert.equal(item.ok, false);
  });

  it("failure report includes config names but never secret values", () => {
    const checks = validateProductionConfig({
      ...baseProductionEnv,
      APP_URL: undefined,
      SUPABASE_SECRET_KEY: "sb_secret_example",
      R2_SECRET_ACCESS_KEY: "secret_example",
      TURNSTILE_SECRET_KEY: "0x4AAAAAADsecret",
    });
    const report = formatProductionConfigReport(checks);
    assert.match(report, /FAIL\tAPP_URL/);
    assert.match(report, /SUPABASE_SECRET_KEY/);
    assertReportHasNoSecrets(report);
  });
});
