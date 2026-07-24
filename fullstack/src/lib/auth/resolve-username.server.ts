import { createAdminClient } from "@/lib/supabase/admin.server";
import { normalizeUsername, parseUsername } from "@/lib/auth/username";

/**
 * Resolve a username to the Auth user's email using the admin client.
 * Returns email for internal signInWithPassword only — never send to the browser.
 */
export async function resolveEmailByUsername(
  rawUsername: string,
): Promise<string | null> {
  const username = parseUsername(rawUsername);
  if (!username) return null;

  const admin = createAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("username", normalizeUsername(username))
    .maybeSingle();

  if (profileError || !profile?.id) {
    return null;
  }

  const { data, error } = await admin.auth.admin.getUserById(profile.id);
  if (error || !data.user?.email) {
    return null;
  }

  return data.user.email;
}
