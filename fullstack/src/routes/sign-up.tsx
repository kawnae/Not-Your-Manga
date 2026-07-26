import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Mail, Lock, ArrowLeft, User, AtSign } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { AuthDecorativeAside } from "@/components/AuthDecorativeAside";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { checkUsernameAvailability, signUp } from "@/lib/auth.functions";
import { resendConfirmationEmail } from "@/lib/auth/password.functions";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import { SIGNED_OUT_ROUTE_ACCESS } from "@/lib/auth/route-access";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";
import {
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/features/privacy/legal-versions";

const RESEND_COOLDOWN_SECONDS = 60;

export const Route = createFileRoute("/sign-up")({
  beforeLoad: async ({ context }) => {
    assertGuestRouteAccess(
      (context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS).state,
    );
  },
  component: SignUpPage,
  head: () => ({
    meta: [
      { title: "Create account — NotYourManga" },
      {
        name: "description",
        content:
          "Create a free NotYourManga account to sync your library, bookmarks, and reading progress across devices.",
      },
      { property: "og:title", content: "Create account — NotYourManga" },
      {
        property: "og:description",
        content:
          "Join NotYourManga and start building your personal manga library.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SignUpPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [usernameHint, setUsernameHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [resendTurnstileToken, setResendTurnstileToken] = useState<
    string | null
  >(null);
  const [resendTurnstileReset, setResendTurnstileReset] = useState(0);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const turnstileSiteKey = getPublicTurnstileSiteKey();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  async function onUsernameBlur() {
    if (!username.trim()) {
      setUsernameHint(null);
      return;
    }
    const result = await checkUsernameAvailability({
      data: { username },
    });
    setUsernameHint(
      result.available
        ? "Username is available."
        : (result.reason ?? "That username is taken."),
    );
  }

  async function handleResendConfirmation() {
    if (pending || resendCooldown > 0 || !email.trim()) return;
    if (!resendTurnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }
    setPending(true);
    setError(null);
    setResendMessage(null);
    try {
      const result = await resendConfirmationEmail({
        data: {
          email,
          turnstileToken: resendTurnstileToken,
          turnstileAction: "resend_confirmation",
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setResendMessage(result.message);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
      setResendTurnstileToken(null);
      setResendTurnstileReset((value) => value + 1);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !email ||
      !password ||
      !username.trim() ||
      !displayName.trim() ||
      pending
    )
      return;
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }
    if (!acceptedLegal) {
      setError("Accept the Terms of Service and Privacy Policy to continue.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await signUp({
        data: {
          username,
          displayName,
          email,
          password,
          acceptedTerms: true,
          acceptedPrivacy: true,
          acceptedTermsVersion: TERMS_VERSION,
          acceptedPrivacyVersion: PRIVACY_VERSION,
          turnstileToken,
          turnstileAction: "sign_up",
        },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (result.needsEmailConfirmation) {
        setPassword("");
        setNeedsEmailConfirmation(true);
        setResendMessage(null);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        return;
      }

      await queryClient.invalidateQueries();
      await router.invalidate();
      await navigate({ to: "/library", search: { tab: undefined } });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
      setTurnstileToken(null);
      setTurnstileReset((value) => value + 1);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-0 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16">
        <section className="mx-auto w-full max-w-md lg:mx-0 lg:pt-8">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to browsing
          </Link>

          <div className="mt-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Create your account
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Free forever. Save your place, build a library, and get updates
              when new chapters arrive.
            </p>
          </div>

          {needsEmailConfirmation ? (
            <div className="mt-8 rounded-xl border border-border bg-surface p-5">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Check your email
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a confirmation link to{" "}
                <span className="text-foreground">{email}</span>. Open it to
                finish creating your account, then sign in.
              </p>
              {resendMessage ? (
                <p className="mt-3 text-sm text-foreground" role="status">
                  {resendMessage}
                </p>
              ) : null}
              {error ? (
                <p className="mt-3 text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="mt-5 space-y-3">
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  action="resend_confirmation"
                  onToken={setResendTurnstileToken}
                  resetSignal={resendTurnstileReset}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      pending || resendCooldown > 0 || !resendTurnstileToken
                    }
                    onClick={() => {
                      void handleResendConfirmation();
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
                  >
                    {pending
                      ? "Sending…"
                      : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : "Resend email"}
                  </button>
                  <Link
                    to="/sign-in"
                    search={{
                      redirect: undefined,
                      error: undefined,
                      message: undefined,
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                  >
                    Back to sign in
                  </Link>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setNeedsEmailConfirmation(false);
                      setError(null);
                      setResendMessage(null);
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-md px-4 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-60"
                  >
                    Use a different email
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              <div className="space-y-1.5">
                <label
                  htmlFor="username"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Username
                </label>
                <div className="relative">
                  <AtSign
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onBlur={() => {
                      void onUsernameBlur();
                    }}
                    placeholder="reader_01"
                    required
                    className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {usernameHint ??
                    "3–24 characters · lowercase a–z, 0–9, underscore"}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="displayName"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Display name
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <input
                    id="displayName"
                    type="text"
                    autoComplete="nickname"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Reader"
                    required
                    maxLength={50}
                    className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                </div>
              </div>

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

              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.5}
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={8}
                    className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded text-muted-foreground transition hover:text-foreground"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  At least 8 characters. We recommend a passphrase.
                </p>
              </div>

              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={acceptedLegal}
                  onChange={(e) => setAcceptedLegal(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border text-accent focus:ring-accent/25"
                />
                <span>
                  I agree to the{" "}
                  <Link
                    to="/terms"
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    Terms of Service
                  </Link>{" "}
                  (v{TERMS_VERSION}) and{" "}
                  <Link
                    to="/privacy"
                    className="text-foreground underline-offset-4 hover:underline"
                  >
                    Privacy Policy
                  </Link>{" "}
                  (v{PRIVACY_VERSION}).
                </span>
              </label>

              <TurnstileWidget
                siteKey={turnstileSiteKey}
                action="sign_up"
                onToken={setTurnstileToken}
                resetSignal={turnstileReset}
              />

              <button
                type="submit"
                disabled={pending || !turnstileToken || !acceptedLegal}
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "Creating account…" : "Create account"}
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-background px-3 font-meta text-xs uppercase tracking-wider text-muted-foreground">
                    or continue with
                  </span>
                </div>
              </div>

              <GoogleAuthButton
                next="/library"
                disabled={!acceptedLegal}
                onError={(message) => {
                  if (!acceptedLegal) {
                    setError(
                      "Accept the Terms of Service and Privacy Policy before continuing with Google.",
                    );
                    return;
                  }
                  setError(message);
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
              />
            </form>
          )}

          {!needsEmailConfirmation ? (
            <p className="mt-8 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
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
          headline="Your manga, your pace."
          description="Track what you read, save what you love, and never lose your place — across any device."
        />
      </main>
    </div>
  );
}
