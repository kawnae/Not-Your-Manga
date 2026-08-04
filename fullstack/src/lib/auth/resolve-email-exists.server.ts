import { getPublicSupabaseEnv } from "@/lib/supabase/env";
import { getSecretSupabaseEnv } from "@/lib/supabase/env.server";

type AdminUserListResponse = {
  users?: Array<{ id?: string; email?: string | null }>;
};

/**
 * Exact email existence check via Auth Admin list filter.
 * Server-only — never call from the browser without a rate-limited server fn.
 */
export async function authEmailExists(email: string): Promise<boolean> {
  const secret = getSecretSupabaseEnv();
  if (!secret) {
    throw new Error(
      "SUPABASE_SECRET_KEY is not configured. Set it in the server environment only.",
    );
  }

  const { VITE_SUPABASE_URL } = getPublicSupabaseEnv();
  const normalized = email.trim().toLowerCase();
  const url = new URL(`${VITE_SUPABASE_URL}/auth/v1/admin/users`);
  url.searchParams.set("page", "1");
  url.searchParams.set("per_page", "50");
  url.searchParams.set("filter", normalized);

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${secret.SUPABASE_SECRET_KEY}`,
      apikey: secret.SUPABASE_SECRET_KEY,
    },
  });

  if (!response.ok) {
    throw new Error(`Email lookup failed (${response.status}).`);
  }

  const body = (await response.json()) as AdminUserListResponse;
  const users = Array.isArray(body.users) ? body.users : [];
  return users.some(
    (user) => (user.email ?? "").trim().toLowerCase() === normalized,
  );
}
