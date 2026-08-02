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
    (message.includes("password") &&
      (message.includes("least") ||
        message.includes("weak") ||
        message.includes("pwned")))
  ) {
    return "Choose a stronger password (at least 8 characters).";
  }

  if (
    message.includes("rate limit") ||
    code.includes("over_request") ||
    code.includes("over_email_send_rate_limit")
  ) {
    if (
      message.includes("email") ||
      code.includes("over_email_send_rate_limit")
    ) {
      return "Supabase is temporarily limiting confirmation emails. Wait a few minutes, or disable Confirm email in the Supabase Auth settings for local testing.";
    }
    return "The authentication service is temporarily limiting sign-ups. Wait a few minutes and try again.";
  }

  if (
    message.includes("mfa") &&
    (message.includes("challenge") || message.includes("expired"))
  ) {
    return "That verification code expired. Request a new one and try again.";
  }

  if (
    message.includes("invalid") &&
    (message.includes("email") || message.includes("address"))
  ) {
    return "Enter a valid email address.";
  }

  if (
    message.includes("invalid") &&
    (message.includes("code") ||
      message.includes("totp") ||
      message.includes("otp"))
  ) {
    return "That verification code is incorrect. Please try again.";
  }

  if (
    code.includes("mfa_factor_name_conflict") ||
    (message.includes("factor") &&
      (message.includes("name") || message.includes("friendly")) &&
      (message.includes("already") ||
        message.includes("exist") ||
        message.includes("conflict")))
  ) {
    return "That authenticator name is already in use. Choose a different name.";
  }

  if (
    message.includes("factor") &&
    message.includes("already") &&
    !message.includes("name")
  ) {
    return "Could not enroll that authenticator. Try again with a different device name.";
  }

  return "Something went wrong. Please try again.";
}

export const GENERIC_PASSWORD_RESET_SENT =
  "If an account exists for that email, a password reset link has been sent.";

export const GENERIC_CONFIRMATION_RESENT =
  "If that email needs confirmation, a new link has been sent.";

export const PASSWORD_UPDATED_MESSAGE =
  "Your password was updated. Sign in with your new password.";
