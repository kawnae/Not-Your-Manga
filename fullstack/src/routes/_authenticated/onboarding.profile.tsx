import { useEffect, useState } from "react";
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import {
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/features/privacy/legal-versions";
import { recordLegalConsent } from "@/features/privacy/privacy.functions";
import { useAuth } from "@/lib/auth";
import {
  checkUsernameAvailability,
  updateCurrentUserProfile,
} from "@/lib/auth.functions";
import { safeReturnPath } from "@/lib/auth/route-access";

export const Route = createFileRoute("/_authenticated/onboarding/profile")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Complete your profile — NotYourManga" },
      {
        name: "description",
        content:
          "Choose a username and display name to finish setting up your account.",
      },
    ],
  }),
  component: OnboardingProfilePage,
});

function OnboardingProfilePage() {
  const { user } = useAuth();
  const { redirect: redirectParam } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [availability, setAvailability] = useState<string | null>(null);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username ?? "");
    setDisplayName(user.displayName ?? user.suggestedDisplayName ?? "");
  }, [user]);

  async function onUsernameBlur() {
    if (!username.trim()) {
      setAvailability(null);
      return;
    }
    const result = await checkUsernameAvailability({
      data: { username },
    });
    setAvailability(
      result.available
        ? "Username is available."
        : (result.reason ?? "That username is taken."),
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!acceptedLegal) {
      setError("Accept the Terms of Service and Privacy Policy to continue.");
      return;
    }
    setPending(true);
    setError(null);

    try {
      const consent = await recordLegalConsent({
        data: {
          acquisitionContext: "onboarding",
          acceptedTermsVersion: TERMS_VERSION,
          acceptedPrivacyVersion: PRIVACY_VERSION,
        },
      });
      if (!consent.ok) {
        setError(consent.error);
        return;
      }

      const result = await updateCurrentUserProfile({
        data: {
          username,
          displayName,
        },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      await queryClient.invalidateQueries();
      await router.invalidate();
      const next = safeReturnPath(redirectParam, "/library");
      if (next === "/library") {
        await navigate({ to: "/library", search: { tab: undefined } });
      } else {
        await navigate({ href: next });
      }
    } catch {
      setError("Could not save your profile. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          Finish your profile
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a unique username. Your display name is what others will see.
          OAuth sign-ups also confirm legal acceptance here.
        </p>

        <form className="mt-8 space-y-5" onSubmit={onSubmit}>
          <div className="space-y-1.5">
            <label
              htmlFor="username"
              className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Username
            </label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onBlur={() => {
                void onUsernameBlur();
              }}
              autoComplete="username"
              required
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              placeholder="reader_01"
            />
            {availability ? (
              <p className="text-xs text-muted-foreground">{availability}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                3–24 characters · a–z, 0–9, underscore
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="displayName"
              className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Display name
            </label>
            <input
              id="displayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="nickname"
              required
              maxLength={50}
              className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              placeholder="Reader"
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={acceptedLegal}
              onChange={(e) => setAcceptedLegal(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border"
            />
            <span>
              I agree to the{" "}
              <Link
                to="/terms"
                className="text-foreground underline-offset-4 hover:underline"
              >
                Terms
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

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending || !acceptedLegal}
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Continue"}
          </button>
        </form>
      </main>
    </div>
  );
}
