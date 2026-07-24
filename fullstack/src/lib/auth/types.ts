export type AuthUser = {
  id: string;
  /** Null while OAuth onboarding is incomplete. */
  username: string | null;
  /** Null while onboarding is incomplete. */
  displayName: string | null;
  /**
   * Prefill-only suggestion from provider metadata when display_name is unset.
   * Never treated as the permanent profile source of truth.
   */
  suggestedDisplayName: string | null;
  /** Own account email from Auth — never another user's. */
  email: string;
  initial: string;
  profileComplete: boolean;
};

export type ProfileRow = {
  username: string | null;
  display_name: string | null;
};

/** Provider metadata may suggest a display name; never derive a username from email. */
export function suggestedDisplayNameFromMetadata(
  metadata: Record<string, unknown> | undefined,
): string | null {
  if (!metadata) return null;
  const candidates = [metadata.full_name, metadata.name, metadata.display_name];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const trimmed = candidate.trim();
    if (trimmed.length >= 1 && trimmed.length <= 50) {
      return trimmed;
    }
  }
  return null;
}

export function mapAuthUser(input: {
  id: string;
  email?: string | null;
  profile: ProfileRow | null;
  userMetadata?: Record<string, unknown>;
}): AuthUser {
  const username = input.profile?.username ?? null;
  const displayName = input.profile?.display_name ?? null;
  const email = input.email?.trim() || "";
  const label = displayName || username || "Reader";
  const suggestedDisplayName = displayName
    ? null
    : suggestedDisplayNameFromMetadata(input.userMetadata);

  return {
    id: input.id,
    username,
    displayName,
    suggestedDisplayName,
    email,
    initial: ([...label][0] || "?").toUpperCase(),
    profileComplete: Boolean(username && displayName),
  };
}

/** Escape text for safe HTML embedding when needed. React text nodes already escape. */
export function escapeDisplayText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function publicAuthError(error: {
  message?: string;
  code?: string;
  status?: number;
}): string {
  const message = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();

  if (
    message.includes("username_taken") ||
    message.includes("duplicate") ||
    code === "23505"
  ) {
    return "Could not create your account. Try a different username or email.";
  }

  if (
    message.includes("invalid_username") ||
    message.includes("invalid_display_name")
  ) {
    return "Could not create your account. Check your username and display name.";
  }

  if (
    code.includes("user_already_exists") ||
    message.includes("already registered") ||
    message.includes("already been registered")
  ) {
    return "Could not create your account. Try a different username or email.";
  }

  if (
    code.includes("weak_password") ||
    (message.includes("password") && message.includes("least"))
  ) {
    return "Choose a stronger password (at least 8 characters).";
  }

  if (message.includes("rate limit") || code.includes("over_request")) {
    return "Too many attempts. Please wait a moment and try again.";
  }

  return "Something went wrong. Please try again.";
}
