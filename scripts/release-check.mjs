#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      ...options.env,
    },
    shell: false,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const ciBuildEnv = {
  APP_URL: "https://app.notyourmanga.workers.dev",
  VITE_SUPABASE_URL: "https://ci-placeholder.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ci_placeholder",
  VITE_TURNSTILE_SITE_KEY: "0x4AAAAAADciplaceholder",
};

run("npm", ["run", "format:check"]);
run("npm", ["run", "typecheck"]);
run("npm", ["run", "lint"]);
run("npm", ["run", "build"], { env: ciBuildEnv });
run("npm", ["run", "test"], {
  env: { ...process.env, REQUIRE_BUILD_OUTPUT: "1" },
});
run("npm", ["run", "deploy:dry-run"], { env: ciBuildEnv });
run("npm", ["run", "preflight:production"], {
  env: {
    ...ciBuildEnv,
    SUPABASE_SECRET_KEY: "sb_secret_ci_placeholder",
    TURNSTILE_SITE_KEY: "0x4AAAAAADciplaceholder",
    TURNSTILE_SECRET_KEY: "0x4AAAAAADcisecret",
    TURNSTILE_HOSTNAMES: "app.notyourmanga.workers.dev",
    R2_ACCOUNT_ID: "00000000000000000000000000000001",
    R2_BUCKET_NAME: "not-your-manga-media",
    R2_ACCESS_KEY_ID: "ci_access_key",
    R2_SECRET_ACCESS_KEY: "ci_secret_key",
    CSP_MODE: "enforce",
    NODE_ENV: "production",
  },
});

console.log("\nrelease:check completed successfully.");
