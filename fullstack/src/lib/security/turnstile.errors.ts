export const TURNSTILE_FAILED_ERROR = "Verification failed. Please try again.";

export const TURNSTILE_UNAVAILABLE_ERROR =
  "Verification is temporarily unavailable. Please try again.";

export const TURNSTILE_MISSING_ERROR =
  "Please complete the verification challenge.";

export class TurnstileError extends Error {
  readonly code:
    | "missing"
    | "invalid"
    | "action_mismatch"
    | "hostname_mismatch"
    | "provider"
    | "misconfigured";

  constructor(
    code: TurnstileError["code"],
    message: string = TURNSTILE_FAILED_ERROR,
  ) {
    super(message);
    this.name = "TurnstileError";
    this.code = code;
  }
}

export function publicTurnstileError(error: unknown): string {
  if (error instanceof TurnstileError) {
    if (error.code === "missing") return TURNSTILE_MISSING_ERROR;
    if (error.code === "provider" || error.code === "misconfigured") {
      return TURNSTILE_UNAVAILABLE_ERROR;
    }
  }
  return TURNSTILE_FAILED_ERROR;
}
