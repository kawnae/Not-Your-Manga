import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Lock, Shield } from "lucide-react";

import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { getAdminPreviewAccess } from "@/lib/admin/preview.functions";
import { signIn } from "@/lib/auth.functions";

export const Route = createFileRoute("/admin/sign-in")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  beforeLoad: async () => {
    // Parent /admin beforeLoad already gates preview + redirects.
    const access = await getAdminPreviewAccess();
    return { adminPreview: access };
  },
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
  const { adminPreview } = Route.useRouteContext();
  const { error: authError } = Route.useSearch();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(
    authError ? "Could not complete sign-in. Please try again." : null,
  );
  const [pending, setPending] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  if (!adminPreview.previewEnabled) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center shadow-soft">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-md bg-primary font-display text-sm font-semibold text-primary-foreground">
            N
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">
            Admin access is not configured
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The admin portal preview gate is disabled. Trusted admin
            authorization arrives in Task 5.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-4 text-sm transition hover:bg-surface"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to website
          </Link>
        </div>
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!identifier || !password || pending) return;
    setPending(true);
    setError(null);

    try {
      const result = await signIn({
        data: { identifier, password },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      await queryClient.invalidateQueries();
      await router.invalidate();
      await navigate({ to: "/admin" });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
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
            <span className="grid h-10 w-10 place-items-center rounded-md bg-primary font-display text-sm font-semibold text-primary-foreground">
              N
            </span>
            <div>
              <p className="font-display text-lg font-semibold tracking-tight">
                NotYourManga
              </p>
              <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                Admin portal
              </p>
            </div>
          </div>

          <div
            role="status"
            className="mt-5 rounded-md border border-border bg-surface px-3 py-2 font-meta text-xs text-muted-foreground"
          >
            Admin UI preview — trusted admin authorization is not connected yet.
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
              <label
                htmlFor="admin-password"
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

            <button
              type="submit"
              disabled={pending}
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
            next="/admin"
            onError={(message) => setError(message)}
          />

          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            This portal is restricted to authorized staff. Signing in here does
            not grant administrator privileges until trusted authorization is
            connected.
          </p>
        </div>
      </div>
    </div>
  );
}
