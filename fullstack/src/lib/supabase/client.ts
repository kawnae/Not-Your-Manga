import { createBrowserClient } from "@supabase/ssr";

import { getPublicSupabaseEnv } from "./env";

/**
 * Browser Supabase client (publishable key only).
 * Safe to use in React components and other client-side code.
 */
export function createClient() {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } =
    getPublicSupabaseEnv();

  return createBrowserClient(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY);
}
