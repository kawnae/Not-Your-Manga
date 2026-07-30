import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { AuthDecorativeAside } from "@/components/AuthDecorativeAside";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { requestPasswordReset } from "@/lib/auth/password.functions";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import { SIGNED_OUT_ROUTE_ACCESS } from "@/lib/auth/route-access";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";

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
      { name: "robots", content: "noindex, nofollow" },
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
      <SiteHeader />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-0 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16">
        <section className="mx-auto w-full max-w-md lg:mx-0 lg:pt-8">
          <Link
            to="/sign-in"
            search={{
              redirect: undefined,
              error: undefined,
              message: undefined,
            }}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to sign in
          </Link>

          <div className="mt-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Reset your password
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter the email for your account. If it exists, we&apos;ll send a
              reset link.
            </p>
          </div>

          {success ? (
            <div className="mt-8 rounded-xl border border-border bg-surface p-5">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Check your email
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">{success}</p>
              <Link
                to="/sign-in"
                search={{
                  redirect: undefined,
                  error: undefined,
                  message: undefined,
                }}
                className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                </div>
              </div>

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
                disabled={pending || !turnstileToken}
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

          {!success ? (
            <p className="mt-8 text-center text-sm text-muted-foreground">
              Remembered your password?{" "}
              <Link
                to="/sign-in"
                search={{
                  redirect: undefined,
                  error: undefined,
                  message: undefined,
                }}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          ) : null}
        </section>

        <AuthDecorativeAside
          headline="Get back to reading."
          description="Reset your password securely, then pick up your library where you left off."
        />
      </main>
    </div>
  );
}
