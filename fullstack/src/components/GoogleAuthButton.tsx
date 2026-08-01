import { useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { startGoogleOAuth } from "@/lib/auth.functions";
import { safeReturnPath } from "@/lib/auth/route-access";

type GoogleAuthButtonProps = {
  next?: string;
  onError?: (message: string) => void;
  className?: string;
  disabled?: boolean;
  label?: string;
};

/**
 * Starts Google OAuth via a server function, then redirects to the provider URL.
 */
export function GoogleAuthButton({
  next = "/library",
  onError,
  className,
  disabled = false,
  label = "Google",
}: GoogleAuthButtonProps) {
  const [pending, setPending] = useState(false);

  async function handleClick() {
    if (pending || disabled) return;
    setPending(true);

    try {
      const result = await startGoogleOAuth({
        data: { next: safeReturnPath(next, "/library") },
      });

      if (!result.ok) {
        onError?.(result.error);
        setPending(false);
        return;
      }

      window.location.assign(result.url);
    } catch {
      onError?.("Could not start Google sign-in. Please try again.");
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      disabled={pending || disabled}
      onClick={() => {
        void handleClick();
      }}
      className={
        className ??
        "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
      }
    >
      <FcGoogle className="h-5 w-5 shrink-0" aria-hidden />
      {pending ? "Connecting…" : label}
    </button>
  );
}
