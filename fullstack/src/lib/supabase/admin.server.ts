import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getPublicSupabaseEnv } from "./env";
import { getSecretSupabaseEnv } from "./env.server";

/**
 * Admin Supabase client using the secret key (bypasses RLS).
 * Server-only — never import into browser modules.
 *
 * Used for username→email login resolution, post-signup consent inserts when
 * no session exists yet, and Auth user deletion during account closure.
 * Must never verify passwords for login, create sessions for browsers, or
 * return Auth users to clients.
 */
export function createAdminClient() {
  const secret = getSecretSupabaseEnv();
  if (!secret) {
    throw new Error(
      "SUPABASE_SECRET_KEY is not configured. Set it in the server environment only.",
    );
  }

  const { VITE_SUPABASE_URL } = getPublicSupabaseEnv();

  return createSupabaseClient(VITE_SUPABASE_URL, secret.SUPABASE_SECRET_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
