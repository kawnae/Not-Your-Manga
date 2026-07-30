import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Eye, EyeOff, Mail, Lock, ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { AuthDecorativeAside } from "@/components/AuthDecorativeAside";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { signIn } from "@/lib/auth.functions";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import {
  safeReturnPath,
  SIGNED_OUT_ROUTE_ACCESS,
} from "@/lib/auth/route-access";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
    message: typeof search.message === "string" ? search.message : undefined,
  }),
  beforeLoad: async ({ context }) => {
    assertGuestRouteAccess(
      (context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS).state,
    );
  },
  component: SignInPage,
  head: () => ({
    meta: [
      { title: "Sign in — NotYourManga" },
      {
        name: "description",
        content:
          "Sign in to NotYourManga to sync your library, bookmarks, and reading progress across devices.",
      },
      { property: "og:title", content: "Sign in — NotYourManga" },
      {
        property: "og:description",
        content: "Sign in to your NotYourManga account.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: NOINDEX_ROBOTS },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SignInPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const turnstileSiteKey = getPublicTurnstileSiteKey();
  const {
    redirect: redirectParam,
    error: authError,
    message: searchMessage,
  } = Route.useSearch();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier || !password || pending) return;
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await signIn({
        data: {
          identifier,
          password,
          turnstileToken,
          turnstileAction: "user_sign_in",
        },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      await queryClient.invalidateQueries();
      await router.invalidate();

      const next = safeReturnPath(redirectParam, "/");

      if (result.mfa === "challenge") {
        await navigate({
          to: "/auth/mfa",
          search: {
            next: next === "/" ? undefined : next,
            mode: "challenge",
          },
        });
        return;
      }

      if (result.mfa === "enroll") {
        await navigate({
          to: "/settings/security",
          search: { enroll: "1" },
        });
        return;
      }

      if (!result.user.profileComplete) {
        await navigate({
          to: "/onboarding/profile",
          search: {
            redirect: next === "/" || next === "/library" ? undefined : next,
          },
        });
      } else if (next === "/") {
        await navigate({ to: "/" });
      } else {
        await navigate({ href: next });
      }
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
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to browsing
          </Link>

          <div className="mt-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to sync your library, bookmarks, and reading progress
              across devices.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="identifier"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Username or email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="reader_01 or you@example.com"
                  required
                  className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-muted-foreground transition hover:text-foreground"
                >
                  Forgot?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded text-muted-foreground transition hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
            </div>

            {searchMessage === "password-updated" && !error ? (
              <p className="text-sm text-foreground" role="status">
                Your password was updated. Sign in with your new password.
              </p>
            ) : null}

            {(error || authError === "auth") && (
              <p className="text-sm text-destructive" role="alert">
                {error ??
                  "Sign-in was cancelled or could not be completed. Please try again."}
              </p>
            )}

            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary/25"
              />
              Keep me signed in
            </label>

            <TurnstileWidget
              siteKey={turnstileSiteKey}
              action="user_sign_in"
              onToken={setTurnstileToken}
              resetSignal={turnstileReset}
            />

            <button
              type="submit"
              disabled={pending || !turnstileToken}
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Signing in…" : "Sign in"}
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
              next={safeReturnPath(redirectParam, "/library")}
              onError={setError}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface disabled:opacity-60"
            />
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            New to NotYourManga?{" "}
            <Link
              to="/sign-up"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
        </section>

        <AuthDecorativeAside
          headline="A quieter place to read manga."
          description="Pick up where you left off, track new chapters, and keep a personal library — free of noise and clutter."
        />
      </main>
    </div>
  );
}
