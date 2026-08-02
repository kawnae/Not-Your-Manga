import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AuthField } from "@/components/AuthField";
import {
  AuthFormTransition,
  AuthTransitionLink,
} from "@/components/AuthFormTransition";
import { AuthPageHeader } from "@/components/AuthPageHeader";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import {
  SIGNUP_STEPPER_LINE_MS,
  SignupStepper,
  type SignupStepperDirection,
  type SignupStepperProgress,
} from "@/components/SignupStepper";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { checkUsernameAvailability, signUp } from "@/lib/auth.functions";
import { resendConfirmationEmail } from "@/lib/auth/password.functions";
import { assertGuestRouteAccess } from "@/lib/auth/guest-route";
import { SIGNED_OUT_ROUTE_ACCESS } from "@/lib/auth/route-access";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

const RESEND_COOLDOWN_SECONDS = 60;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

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
      { name: "robots", content: NOINDEX_ROBOTS },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SignUpPage() {
  const [activeStep, setActiveStep] = useState<1 | 2>(1);
  const [visualStep, setVisualStep] = useState<1 | 2>(1);
  const [stepperProgress, setStepperProgress] =
    useState<SignupStepperProgress>("empty");
  const [stepperDirection, setStepperDirection] =
    useState<SignupStepperDirection>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [usernameHint, setUsernameHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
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
  const stepperAnimatingRef = useRef(false);
  const stepperTimerRef = useRef<number | null>(null);

  const passwordsMatch =
    password.length > 0 &&
    confirmPassword.length > 0 &&
    password === confirmPassword;

  const canContinueStep1 =
    Boolean(email.trim()) && password.length >= 8 && passwordsMatch;

  const canSubmit =
    canContinueStep1 &&
    Boolean(username.trim()) &&
    Boolean(displayName.trim()) &&
    Boolean(turnstileToken);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      if (stepperTimerRef.current != null) {
        window.clearTimeout(stepperTimerRef.current);
        stepperTimerRef.current = null;
      }
    };
  }, []);

  function clearStepperTimer() {
    if (stepperTimerRef.current != null) {
      window.clearTimeout(stepperTimerRef.current);
      stepperTimerRef.current = null;
    }
  }

  function advanceToStep2() {
    if (stepperAnimatingRef.current) return;

    if (prefersReducedMotion()) {
      setActiveStep(2);
      setVisualStep(2);
      setStepperProgress("full");
      setStepperDirection(null);
      return;
    }

    stepperAnimatingRef.current = true;
    setActiveStep(2);
    setVisualStep(1);
    setStepperDirection("forward");
    setStepperProgress("full");
    clearStepperTimer();
    stepperTimerRef.current = window.setTimeout(() => {
      setVisualStep(2);
      setStepperDirection(null);
      stepperAnimatingRef.current = false;
      stepperTimerRef.current = null;
    }, SIGNUP_STEPPER_LINE_MS);
  }

  function returnToStep1() {
    if (stepperAnimatingRef.current) return;

    if (prefersReducedMotion()) {
      setActiveStep(1);
      setVisualStep(1);
      setStepperProgress("empty");
      setStepperDirection(null);
      return;
    }

    stepperAnimatingRef.current = true;
    setActiveStep(1);
    setVisualStep(1);
    setStepperDirection("backward");
    setStepperProgress("empty");
    clearStepperTimer();
    stepperTimerRef.current = window.setTimeout(() => {
      setStepperDirection(null);
      stepperAnimatingRef.current = false;
      stepperTimerRef.current = null;
    }, SIGNUP_STEPPER_LINE_MS);
  }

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

  function goToStep(step: 1 | 2) {
    if (stepperAnimatingRef.current) return;
    if (step === 2 && !canContinueStep1) return;
    if (step === activeStep && step === visualStep) return;
    setError(null);
    if (step === 2) {
      advanceToStep2();
    } else {
      returnToStep1();
    }
  }

  function handleContinueToProfile(e: React.FormEvent) {
    e.preventDefault();
    if (stepperAnimatingRef.current) return;
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    advanceToStep2();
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
    if (activeStep !== 2) return;
    if (
      !email ||
      !password ||
      password !== confirmPassword ||
      !username.trim() ||
      !displayName.trim() ||
      pending
    )
      return;
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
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
        setConfirmPassword("");
        setNeedsEmailConfirmation(true);
        setResendMessage(null);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        return;
      }

      await queryClient.invalidateQueries();
      invalidateRouteAccessCache();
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

  const confirmPasswordDescription =
    confirmPassword.length > 0 && password !== confirmPassword
      ? "Passwords do not match."
      : undefined;

  return (
    <div className="min-h-screen bg-transparent">
      <AuthPageHeader />

      <main className="mx-auto flex max-w-7xl justify-center px-4 pb-10 pt-2 sm:px-6 sm:pt-4 lg:px-8 lg:pb-14 lg:pt-6">
        <AuthFormTransition className="nym-auth-panel relative w-full max-w-[30rem]">
          <div className="flex min-h-[2.75rem] items-center justify-center text-center sm:min-h-[3rem]">
            <h1 className="font-display text-[1.75rem] font-semibold text-foreground dark:text-white sm:text-[2rem]">
              Create an account
            </h1>
          </div>

          {needsEmailConfirmation ? (
            <div className="mt-8 rounded-xl border border-[#e5e7eb] bg-white p-5 dark:border-[#333] dark:bg-[#2a2a2a]">
              <h2 className="text-lg font-semibold text-foreground dark:text-white">
                Check your email
              </h2>
              <p className="mt-2 text-sm text-foreground dark:text-white">
                We sent a confirmation link to{" "}
                <span className="font-medium">{email}</span>. Open it to finish
                creating your account, then sign in.
              </p>
              {resendMessage ? (
                <p
                  className="mt-3 text-sm text-foreground dark:text-white"
                  role="status"
                >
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
                    className="inline-flex h-10 items-center justify-center rounded-full border border-[#e5e7eb] bg-white px-4 text-sm text-foreground transition hover:bg-black/[0.03] disabled:opacity-60 dark:border-white/15 dark:bg-[#2a2a2a] dark:text-white dark:hover:bg-[#333]"
                  >
                    {pending
                      ? "Sending…"
                      : resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : "Resend email"}
                  </button>
                  <AuthTransitionLink
                    to="/sign-in"
                    search={{
                      redirect: undefined,
                      error: undefined,
                      message: undefined,
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-4 text-sm font-medium text-white transition hover:opacity-90"
                  >
                    Back to sign in
                  </AuthTransitionLink>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setNeedsEmailConfirmation(false);
                      setActiveStep(1);
                      setVisualStep(1);
                      setStepperProgress("empty");
                      setStepperDirection(null);
                      stepperAnimatingRef.current = false;
                      clearStepperTimer();
                      setError(null);
                      setResendMessage(null);
                    }}
                    className="inline-flex h-10 items-center justify-center rounded-full px-4 text-sm text-foreground transition hover:opacity-80 disabled:opacity-60 dark:text-white"
                  >
                    Use a different email
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-8 space-y-8 text-center">
                <SignupStepper
                  formStep={activeStep}
                  visualStep={visualStep}
                  progress={stepperProgress}
                  direction={stepperDirection}
                  canSelectStep2={canContinueStep1}
                  onSelectStep={goToStep}
                />
              </div>

              {activeStep === 1 ? (
                <form
                  className="mt-8 space-y-5"
                  onSubmit={handleContinueToProfile}
                >
                  <AuthField
                    id="email"
                    label="Email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />

                  <AuthField
                    id="password"
                    label="Password"
                    type="password"
                    passwordToggle
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    description="At least 8 characters. We recommend a passphrase."
                  />

                  <AuthField
                    id="confirmPassword"
                    label="Confirm password"
                    type="password"
                    passwordToggle
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    invalid={
                      confirmPassword.length > 0 && password !== confirmPassword
                    }
                    description={confirmPasswordDescription}
                  />

                  {error ? (
                    <p className="text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={!canContinueStep1}
                    className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-primary disabled:opacity-45 disabled:hover:opacity-45"
                  >
                    Continue
                  </button>
                </form>
              ) : (
                <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
                  <AuthField
                    id="username"
                    label="Username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onBlur={() => {
                      void onUsernameBlur();
                    }}
                    required
                    description={
                      usernameHint ??
                      "3–24 characters · lowercase a–z, 0–9, underscore"
                    }
                  />

                  <AuthField
                    id="displayName"
                    label="Display name"
                    type="text"
                    autoComplete="nickname"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    maxLength={50}
                  />

                  {error ? (
                    <p className="text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  ) : null}

                  <TurnstileWidget
                    siteKey={turnstileSiteKey}
                    action="sign_up"
                    onToken={setTurnstileToken}
                    resetSignal={turnstileReset}
                  />

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="inline-flex h-12 flex-1 items-center justify-center rounded-full border border-[#e5e7eb] bg-transparent text-sm font-semibold text-foreground transition hover:bg-black/[0.03] dark:border-[#333] dark:text-white dark:hover:bg-[#2a2a2a]"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={pending || !canSubmit}
                      className="inline-flex h-12 flex-[1.4] items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-primary disabled:opacity-45 disabled:hover:opacity-45"
                    >
                      {pending ? "Creating account…" : "Create account"}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-5 space-y-5">
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-[#e5e7eb] dark:border-[#333]" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-background px-3 text-xs font-semibold tracking-[0.08em] text-foreground dark:text-white">
                      OR
                    </span>
                  </div>
                </div>

                <GoogleAuthButton
                  next="/library"
                  onError={(message) => {
                    setError(message);
                  }}
                  label="Continue with Google"
                  className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-full border-0 bg-[#000] text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                />

                <p className="text-center text-sm text-foreground dark:text-white">
                  Already have an account?{" "}
                  <AuthTransitionLink
                    to="/sign-in"
                    search={{
                      redirect: undefined,
                      error: undefined,
                      message: undefined,
                    }}
                    className="font-semibold uppercase tracking-wide text-primary no-underline transition hover:underline hover:underline-offset-2"
                  >
                    Sign in
                  </AuthTransitionLink>
                </p>

                <p className="nym-auth-field-description !mt-12 text-center">
                  By creating an account you&apos;re agreeing to our{" "}
                  <Link
                    to="/information"
                    search={{ section: "terms" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary underline underline-offset-2"
                  >
                    Terms of Use
                  </Link>{" "}
                  &amp;{" "}
                  <Link
                    to="/information"
                    search={{ section: "privacy" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary underline underline-offset-2"
                  >
                    Privacy Policy
                  </Link>{" "}
                  and confirm that you are at least 13 years old.
                </p>
              </div>
            </>
          )}
        </AuthFormTransition>
      </main>
    </div>
  );
}
