import fs from "node:fs";
import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import {
  defineConfig,
  loadEnv,
  type PluginOption,
  type UserConfig,
} from "vite";

/**
 * In development, prefer `fullstack/.env.local` over inherited shell exports.
 * Vite/loadEnv otherwise lets process.env win — a stale production
 * `VITE_TURNSTILE_SITE_KEY` in the shell causes Turnstile 110200 on localhost.
 */
function applyDevEnvLocalOverrides(cwd: string): void {
  const envLocalPath = path.resolve(cwd, ".env.local");
  if (!fs.existsSync(envLocalPath)) return;

  for (const line of fs.readFileSync(envLocalPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

export default defineConfig(({ command, mode }): UserConfig => {
  const cwd = process.cwd();
  if (mode === "development") {
    applyDevEnvLocalOverrides(cwd);
  }

  const loadedEnv = loadEnv(mode, cwd, "VITE_");
  const envDefine: Record<string, string> = {};

  for (const [key, value] of Object.entries(loadedEnv)) {
    envDefine[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  const isDevBuild = command === "build" && mode === "development";

  const plugins: PluginOption[] = [
    tailwindcss(),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**", "**/*.server.ts", "**/*.server.tsx"],
          specifiers: [
            "server-only",
            "@tanstack/react-start/server",
            "@/lib/supabase/admin.server",
            "@/lib/supabase/env.server",
            "@/lib/supabase/server.server",
            "@/lib/auth/authorize.server",
            "@/lib/auth/rate-limit.server",
            "@/lib/auth/resolve-username.server",
            "@/lib/security/csp.server",
            "@/lib/security/csrf.server",
            "@/lib/security/create-security-middleware.server",
            "@/lib/security/logger.server",
            "@/lib/security/request-context.server",
            "@/lib/security/security-config.server",
            "@/lib/security/security-headers.server",
            "@/lib/security/turnstile.server",
            "@/features/catalogue/catalogue.repository.server",
            "@/features/catalogue-provider/provider.factory.server",
            "@/features/catalogue-provider/provider-http.server",
            "@/features/catalogue-provider/provider.server",
            "@/features/tracker/tracker.repository.server",
            "@/features/profile-media/profile-media.server",
            "@/features/profile-media/profile-media.handlers.server",
          ],
        },
      },
    }),
  ];

  if (command === "build") {
    plugins.push(
      nitro({
        compatibilityDate: "2026-07-25",
        defaultPreset: "cloudflare-module",
        sourcemap: false,
        // Do not edge-cache identity-dependent HTML or server functions.
        // Hashed /assets/* remain cacheable by default.
        routeRules: {
          "/library": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/library/**": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/onboarding/**": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/auth/callback": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/auth/mfa": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/auth/update-password": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/forgot-password": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/settings/**": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/sign-in": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/sign-up": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/admin": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/admin/**": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
          "/_serverFn/**": {
            cache: false,
            headers: {
              "cache-control":
                "private, no-cache, no-store, must-revalidate, max-age=0",
              pragma: "no-cache",
              expires: "0",
              vary: "Cookie, Authorization",
            },
          },
        },
      }),
    );
  }

  plugins.push(viteReact());

  const config: UserConfig = {
    define: envDefine,
    css: { transformer: "lightningcss" },
    build: {
      // Do not publish browser source maps publicly.
      sourcemap: false,
      // Cloudflare provides this built-in module inside the Worker runtime.
      // Keep it external to Vite/Rolldown's Node-oriented SSR resolution.
      rolldownOptions: { external: ["cloudflare:workers"] },
    },
    resolve: {
      tsconfigPaths: true,
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      exclude: ["cloudflare:workers"],
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "react-icons/fa",
        "react-icons/fc",
      ],
      ignoreOutdatedRequests: true,
    },
    server: {
      host: "::",
      port: 8080,
    },
    plugins,
  };

  if (isDevBuild) {
    config.environments = {
      client: {
        define: { "process.env.NODE_ENV": JSON.stringify("development") },
      },
    };
  }

  return config;
});
