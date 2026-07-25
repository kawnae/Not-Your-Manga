import { createServerClient } from "@supabase/ssr";
import {
  getCookies,
  getResponseHeader,
  setCookie,
  setResponseHeader,
} from "@tanstack/react-start/server";

import type { Database } from "@/types/database.generated";

import {
  applyResponseHeaderMap,
  AUTH_VARY_TOKENS,
  mergeVaryHeader,
} from "./cache-headers";
import { writeCookiesToResponse } from "./cookie-adapter";
import { getPublicSupabaseEnv } from "./env";

/**
 * Per-request authenticated SSR Supabase client with cookie sessions.
 * Server-only — create a new client for every request; never share globally.
 * Uses the publishable key only (never the admin/secret key).
 */
export function createClient() {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } =
    getPublicSupabaseEnv();

  return createServerClient<Database>(
    VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return Object.entries(getCookies()).map(([name, value]) => ({
            name,
            value,
          }));
        },
        setAll(cookiesToSet, headers) {
          writeCookiesToResponse(cookiesToSet, (name, value, options) => {
            setCookie(name, value, options);
          });

          // Forward every Supabase cache header; merge Vary instead of replacing.
          applyResponseHeaderMap(
            headers,
            (name, value) => setResponseHeader(name, value),
            (name) => getResponseHeader(name),
          );

          setResponseHeader(
            "Vary",
            mergeVaryHeader(
              getResponseHeader("vary") ?? getResponseHeader("Vary"),
              AUTH_VARY_TOKENS,
            ),
          );
        },
      },
    },
  );
}
