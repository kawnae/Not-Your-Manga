import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { AuthField } from "@/components/AuthField";
import { AuthPageHeader } from "@/components/AuthPageHeader";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { requestPasswordReset } from "@/lib/auth/password.functions";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import { SIGNED_OUT_ROUTE_ACCESS } from "@/lib/auth/route-access";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

export const Route = createFileRoute("/forgot-password")({
  beforeLoad: async ({ context }) => {
    assertGuestRouteAccess(
      (context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS).state,
    );
  },
  component: ForgotPasswordPage,
  head: () => ({
    meta: [
      { title: "Forgot password — NotYourManga" },
      {
        name: "description",
        content: "Request a password reset link for your NotYourManga account.",
      },
      { property: "og:title", content: "Forgot password — NotYourManga" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: NOINDEX_ROBOTS },
    ],
  }),
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const turnstileSiteKey = getPublicTurnstileSiteKey();

  const canSubmit = Boolean(email.trim()) && Boolean(turnstileToken);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || pending) return;
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }

    setPending(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await requestPasswordReset({
        data: {
          email,
          turnstileToken,
          turnstileAction: "forgot_password",
        },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSuccess(result.message);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
      setTurnstileToken(null);
      setTurnstileReset((value) => value + 1);
    }
  }

  return (
    <div className="min-h-screen bg-transparent">
      <AuthPageHeader />

      <main className="mx-auto flex max-w-7xl justify-center px-4 pb-10 pt-2 sm:px-6 sm:pt-4 lg:px-8 lg:pb-14 lg:pt-6">
        <section className="nym-auth-panel relative w-full max-w-[30rem]">
          <div className="flex min-h-[2.75rem] items-center justify-center text-center sm:min-h-[3rem]">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-tight text-foreground dark:text-white sm:text-[2rem]">
              Reset your password
            </h1>
          </div>

          {success ? (
            <div className="mt-8 space-y-5 text-center">
              <p
                className="text-sm text-foreground dark:text-white"
                role="status"
              >
                {success}
              </p>
              <Link
                to="/sign-in"
                search={{
                  redirect: undefined,
                  error: undefined,
                  message: undefined,
                }}
                className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition hover:opacity-90"
              >
                Sign in
              </Link>
            </div>
          ) : (
            <>
              <p className="nym-auth-field-description mt-8 text-center">
                Enter the email for your account. If it exists, we&apos;ll send
                a reset link.
              </p>

              <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                <AuthField
                  id="email"
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />

                {error ? (
                  <p className="text-sm text-destructive" role="alert">
                    {error}
                  </p>
                ) : null}

                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  action="forgot_password"
                  onToken={setTurnstileToken}
                  resetSignal={turnstileReset}
                />

                <button
                  type="submit"
                  disabled={pending || !canSubmit}
                  className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-primary disabled:opacity-45 disabled:hover:opacity-45"
                >
                  {pending ? "Sending…" : "Send reset link"}
                </button>
              </form>

              <p className="mt-8 text-center">
                <Link
                  to="/sign-in"
                  search={{
                    redirect: undefined,
                    error: undefined,
                    message: undefined,
                  }}
                  className="text-sm font-semibold uppercase tracking-wide text-primary no-underline transition hover:underline hover:underline-offset-2"
                >
                  Sign in
                </Link>
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
