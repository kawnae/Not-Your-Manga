import { useEffect, useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/lib/auth";
import {
  checkUsernameAvailability,
  updateCurrentUserProfile,
} from "@/lib/auth.functions";
import { safeReturnPath } from "@/lib/auth/route-access";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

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
      { name: "robots", content: NOINDEX_ROBOTS },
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
    setPending(true);
    setError(null);

    try {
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
      invalidateRouteAccessCache();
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
    <div className="min-h-screen bg-transparent">
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <h1 className="font-display text-3xl font-semibold">
          Finish your profile
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a unique username. Your display name is what others will see.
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

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Continue"}
          </button>
        </form>
      </main>
    </div>
  );
}
