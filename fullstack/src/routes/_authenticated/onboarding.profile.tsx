import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AuthField } from "@/components/AuthField";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth } from "@/lib/auth";
import {
  checkUsernameAvailability,
  updateCurrentUserProfile,
} from "@/lib/auth.functions";
import {
  getUsernameFormatError,
  isUsernameFormatValid,
} from "@/lib/auth/field-rules";
import { safeReturnPath } from "@/lib/auth/route-access";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

const USERNAME_CHECK_DEBOUNCE_MS = 400;

export const Route = createFileRoute("/_authenticated/onboarding/profile")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Choose your username — NotYourManga" },
      {
        name: "description",
        content: "Choose a username to finish setting up your account.",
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
  const [usernameRemoteError, setUsernameRemoteError] = useState<string | null>(
    null,
  );
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const usernameCheckSeq = useRef(0);

  const usernameFormatError = getUsernameFormatError(username);
  const usernameError = usernameFormatError ?? usernameRemoteError;

  const canSubmit =
    isUsernameFormatValid(username) &&
    usernameAvailable &&
    !usernameChecking &&
    !usernameError;

  useEffect(() => {
    if (!user) return;
    setUsername(user.username ?? "");
  }, [user]);

  useEffect(() => {
    setUsernameRemoteError(null);
    setUsernameAvailable(false);

    if (!isUsernameFormatValid(username)) {
      setUsernameChecking(false);
      return;
    }

    if (user?.username && username.trim().toLowerCase() === user.username) {
      setUsernameAvailable(true);
      setUsernameChecking(false);
      return;
    }

    const seq = ++usernameCheckSeq.current;
    setUsernameChecking(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await checkUsernameAvailability({
            data: { username },
          });
          if (seq !== usernameCheckSeq.current) return;
          if (result.available) {
            setUsernameAvailable(true);
            setUsernameRemoteError(null);
          } else {
            setUsernameAvailable(false);
            setUsernameRemoteError(result.reason ?? "That username is taken");
          }
        } catch {
          if (seq !== usernameCheckSeq.current) return;
          setUsernameAvailable(false);
          setUsernameRemoteError("Could not check username");
        } finally {
          if (seq === usernameCheckSeq.current) {
            setUsernameChecking(false);
          }
        }
      })();
    }, USERNAME_CHECK_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [username, user?.username]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !canSubmit) return;
    setPending(true);
    setError(null);

    try {
      const result = await updateCurrentUserProfile({
        data: {
          username,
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
        <h1 className="text-3xl font-semibold">Choose your username</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick the public username other readers will see across NotYourManga.
        </p>

        <form className="mt-8 space-y-5" onSubmit={onSubmit}>
          <AuthField
            id="username"
            label="Username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            maxLength={24}
            error={usernameError}
          />

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={pending || !canSubmit}
            className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Saving…" : "Continue"}
          </button>
        </form>
      </main>
    </div>
  );
}
