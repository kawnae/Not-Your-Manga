import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getPublicSupabaseEnv, getSecretSupabaseEnv } from "./env";

/**
 * Admin Supabase client using the secret key (bypasses RLS).
 * Server-only — never import this into browser code.
 * Use only for privileged operations.
 */
export function createAdminClient() {
  const { VITE_SUPABASE_URL } = getPublicSupabaseEnv();
  const { SUPABASE_SECRET_KEY } = getSecretSupabaseEnv();

  return createSupabaseClient(VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
