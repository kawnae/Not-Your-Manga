import {
  AUTH_SERVICE_ATTEMPT_LIMIT_ERROR,
  CONFIRMATION_EMAIL_LIMIT_ERROR,
} from "./field-rules.ts";

export type AuthUser = {
  id: string;
  /** Null while OAuth onboarding is incomplete. */
  username: string | null;
  /** Own account email from Auth — never another user's. */
  email: string;
  initial: string;
  avatarUrl: string;
  profileCoverUrl: string;
  profileComplete: boolean;
};

export type ProfileRow = {
  username: string | null;
};

export function mapAuthUser(input: {
  id: string;
  email?: string | null;
  profile: ProfileRow | null;
}): AuthUser {
  const username = input.profile?.username ?? null;
  const email = input.email?.trim() || "";
  const label = username || email || "?";

  return {
    id: input.id,
    username,
    email,
    initial: ([...label][0] || "?").toUpperCase(),
    avatarUrl: `/media/profiles/${encodeURIComponent(input.id)}/avatar`,
    profileCoverUrl: `/media/profiles/${encodeURIComponent(input.id)}/cover`,
    profileComplete: Boolean(username),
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
    message.includes("invalid profile")
  ) {
    return "Could not create your account. Check your username.";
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
      return CONFIRMATION_EMAIL_LIMIT_ERROR;
    }
    return AUTH_SERVICE_ATTEMPT_LIMIT_ERROR;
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
    return "Please enter a valid email";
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
