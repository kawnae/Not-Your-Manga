import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Lock, LogOut, Shield } from "lucide-react";

import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandWordmark } from "@/components/BrandWordmark";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { Button } from "@/components/ui/button";
import type { AdminPortalAccess } from "@/lib/admin/access.logic";
import { signIn, signOut } from "@/lib/auth.functions";
import { safeReturnPath } from "@/lib/auth/route-access";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import type { AuthUser } from "@/lib/auth";
import { getPublicTurnstileSiteKey } from "@/lib/security/turnstile-public";

export const Route = createFileRoute("/admin/sign-in")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === "string" ? search.error : undefined,
    denied: typeof search.denied === "string" ? search.denied : undefined,
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: AdminSignInPage,
  head: () => ({
    meta: [
      { title: "Admin sign in — NotYourManga" },
      {
        name: "description",
        content: "Sign in to the NotYourManga admin portal.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

function AdminSignInPage() {
  const { adminAccess } = Route.useRouteContext() as {
    adminAccess: AdminPortalAccess;
  };
  const {
    error: authError,
    denied,
    redirect: redirectParam,
  } = Route.useSearch();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    authError ? "Could not complete sign-in. Please try again." : null,
  );
  const [pending, setPending] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const turnstileSiteKey = getPublicTurnstileSiteKey();
  const postAuthDestination = safeReturnPath(redirectParam, "/admin");

  const showDenied =
    adminAccess.status === "forbidden" ||
    (denied === "1" && adminAccess.status !== "signed_out");

  if (showDenied && adminAccess.status === "forbidden") {
    return (
      <AdminAccessDenied
        user={adminAccess.user}
        onSignedOut={async () => {
          await queryClient.clear();
          invalidateRouteAccessCache();
          await router.invalidate();
          await navigate({
            to: "/admin/sign-in",
            search: {
              denied: undefined,
              error: undefined,
              redirect: undefined,
            },
          });
        }}
      />
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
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
          turnstileAction: "admin_sign_in",
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      await queryClient.invalidateQueries();
      invalidateRouteAccessCache();
      await router.invalidate();

      if (result.mfa === "challenge") {
        await navigate({
          to: "/auth/mfa",
          search: {
            next:
              postAuthDestination === "/admin" ? "/admin" : postAuthDestination,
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
          search: { redirect: postAuthDestination },
        });
        return;
      }

      await navigate({ href: postAuthDestination });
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
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          Public website
        </Link>

        <div className="mt-8 rounded-lg border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="flex items-center gap-3">
            <BrandLogo size={40} />
            <div>
              <BrandWordmark lockup className="block text-xl text-foreground" />
              <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                Admin portal
              </p>
            </div>
          </div>

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="admin-identifier"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Username or email
              </label>
              <input
                id="admin-identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                className="h-11 w-full rounded-md border border-border bg-background px-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="admin-password"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-muted-foreground transition hover:text-foreground"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="h-11 w-full rounded-md border border-border bg-background py-2 pl-9 pr-11 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
            </div>

            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <TurnstileWidget
              siteKey={turnstileSiteKey}
              action="admin_sign_in"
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
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
              or
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <GoogleAuthButton
            next={postAuthDestination}
            onError={(message) => setError(message)}
          />

          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            This portal is restricted to authorized staff. Access requires a
            trusted administrator role assigned in Supabase.
          </p>
        </div>
      </div>
    </div>
  );
}

function AdminAccessDenied({
  user,
  onSignedOut,
}: {
  user: AuthUser;
  onSignedOut: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await signOut({ data: { scope: "local" } });
      await onSignedOut();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-transparent px-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center shadow-soft">
        <span className="mx-auto grid h-10 w-10 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
          N
        </span>
        <h1 className="mt-5 font-display text-2xl font-semibold">
          This account does not have admin access.
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Signed in as{" "}
          {user.username ? `@${user.username}` : user.displayName || "reader"}.
          Administrator roles are assigned manually by Auth user UUID.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/">Back to website</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={pending}
            onClick={() => {
              void handleSignOut();
            }}
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
            {pending ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </div>
    </div>
  );
}
