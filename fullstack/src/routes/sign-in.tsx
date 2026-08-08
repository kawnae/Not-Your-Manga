import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AuthField } from "@/components/AuthField";
import {
  AuthFormTransition,
  AuthTransitionLink,
} from "@/components/AuthFormTransition";
import { AuthPageHeader } from "@/components/AuthPageHeader";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { Checkbox } from "@/components/ui/checkbox";
import { signIn } from "@/lib/auth.functions";
import {
  getSignInIdentifierError,
  isAuthAttemptLimitError,
  SIGN_IN_CREDENTIALS_ERROR,
} from "@/lib/auth/field-rules";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import {
  safeReturnPath,
  SIGNED_OUT_ROUTE_ACCESS,
} from "@/lib/auth/route-access";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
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
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [credentialsError, setCredentialsError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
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

  const identifierError = getSignInIdentifierError(identifier);
  const canSubmit =
    Boolean(identifier.trim()) &&
    !identifierError &&
    Boolean(password) &&
    Boolean(turnstileToken);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier || !password || pending || identifierError) return;
    if (!turnstileToken) {
      setFormError("Please complete the verification challenge.");
      return;
    }

    setPending(true);
    setCredentialsError(null);
    setFormError(null);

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
        if (
          result.error === SIGN_IN_CREDENTIALS_ERROR ||
          isAuthAttemptLimitError(result.error)
        ) {
          setCredentialsError(result.error);
        } else {
          setFormError(result.error);
        }
        return;
      }

      // Default post-login home is /library (same as guest-route bounce).
      // Navigate before router.invalidate() so a guest beforeLoad redirect to
      // /library is not overwritten by a navigate("/") from an empty redirect.
      const next = safeReturnPath(redirectParam, "/library");

      if (result.mfa === "challenge") {
        await navigate({
          to: "/auth/mfa",
          search: {
            next: next === "/library" ? undefined : next,
            mode: "challenge",
          },
        });
      } else if (result.mfa === "enroll") {
        await navigate({
          to: "/settings",
          search: { tab: "security", enroll: "1" },
        });
      } else if (!result.user.profileComplete) {
        await navigate({
          to: "/onboarding/profile",
          search: {
            redirect: next === "/library" ? undefined : next,
          },
        });
      } else if (next === "/library") {
        await navigate({ to: "/library", search: { tab: undefined } });
      } else {
        await navigate({ href: next });
      }

      await queryClient.invalidateQueries();
      invalidateRouteAccessCache();
      await router.invalidate();
    } catch {
      setFormError("Something went wrong. Please try again.");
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
        <AuthFormTransition className="nym-auth-panel relative w-full max-w-[30rem]">
          <div className="flex min-h-[2.75rem] items-center justify-center text-center sm:min-h-[3rem]">
            <h1 className="font-display text-[1.75rem] font-semibold text-foreground dark:text-white sm:text-[2rem]">
              Sign in to your account
            </h1>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <AuthField
              id="identifier"
              label="Username or email address"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setCredentialsError(null);
              }}
              required
              error={identifierError}
            />

            <div className="space-y-1.5">
              <AuthField
                id="password"
                label="Your password"
                type="password"
                passwordToggle
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setCredentialsError(null);
                }}
                required
              />
              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="nym-auth-field-description cursor-pointer no-underline transition hover:underline hover:underline-offset-2 hover:!text-black dark:hover:!text-white"
                >
                  Forgot password?
                </Link>
              </div>
              {credentialsError ? (
                <p
                  className="nym-auth-field-description nym-auth-field-error"
                  role="alert"
                >
                  {credentialsError}
                </p>
              ) : null}
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-foreground dark:text-white">
              <Checkbox className="size-4 rounded-[4px] border-[#d1d5db] shadow-none data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-white dark:border-[#454545] dark:bg-transparent dark:data-[state=checked]:border-primary dark:data-[state=checked]:bg-primary dark:data-[state=checked]:text-white" />
              Keep me signed in
            </label>

            {searchMessage === "password-updated" &&
            !credentialsError &&
            !formError ? (
              <p
                className="text-sm text-foreground dark:text-white"
                role="status"
              >
                Your password was updated. Sign in with your new password.
              </p>
            ) : null}

            {(formError || authError === "auth") && (
              <p className="text-sm text-destructive" role="alert">
                {formError ??
                  "Sign-in was cancelled or could not be completed. Please try again."}
              </p>
            )}

            <TurnstileWidget
              siteKey={turnstileSiteKey}
              action="user_sign_in"
              onToken={setTurnstileToken}
              resetSignal={turnstileReset}
            />

            <button
              type="submit"
              disabled={pending || !canSubmit}
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-primary disabled:opacity-45 disabled:hover:opacity-45"
            >
              {pending ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="relative my-7">
            <div className="absolute inset-0 flex items-center" aria-hidden>
              <span className="w-full border-t border-[#e5e7eb] dark:border-[#333]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-background px-3 text-xs font-semibold tracking-[0.08em] text-foreground dark:text-white">
                OR
              </span>
            </div>
          </div>

          <GoogleAuthButton
            next={safeReturnPath(redirectParam, "/library")}
            onError={setFormError}
            label="Continue with Google"
            className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-full border-0 bg-[#000] text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          />

          <p className="mt-8 text-center">
            <AuthTransitionLink
              to="/sign-up"
              className="text-sm font-semibold uppercase tracking-wide text-primary no-underline transition hover:underline hover:underline-offset-2"
            >
              Create account
            </AuthTransitionLink>
          </p>
        </AuthFormTransition>
      </main>
    </div>
  );
}
