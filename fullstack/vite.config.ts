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

export default defineConfig(({ command, mode }): UserConfig => {
  const loadedEnv = loadEnv(mode, process.cwd(), "VITE_");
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
            "@/lib/security/media-response.server",
            "@/lib/security/request-context.server",
            "@/lib/security/security-config.server",
            "@/lib/security/security-headers.server",
            "@/lib/security/turnstile.server",
            "@/features/admin/catalogue/catalogue.repository.server",
            "@/features/admin/chapters/chapter.repository.server",
            "@/features/media/media.repository.server",
            "@/features/media/r2.server",
            "@/features/media/r2-env.server",
            "@/features/media/image-metadata.server",
            "@/features/catalogue/public-catalogue.repository.server",
            "@/features/privacy/consent.server",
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
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "react-icons/fa",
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
