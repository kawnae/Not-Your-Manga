import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/auth.functions";
import { updatePasswordAfterRecovery } from "@/lib/auth/password.functions";
import { assertRecoverySession } from "@/lib/auth/recovery.functions";
import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideRecoveryRouteAccess,
  SIGNED_OUT_ROUTE_ACCESS,
} from "@/lib/auth/route-access";
import cover from "@/assets/covers/cover6.jpg";

export const Route = createFileRoute("/auth/update-password")({
  beforeLoad: async ({ context }) => {
    const state = (context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS).state;
    applyRouteDecision(decideRecoveryRouteAccess(state));

    const user = await getCurrentUser();
    if (!user) {
      applyRouteDecision({ action: "redirect", to: "/forgot-password" });
      return;
    }

    const recovery = await assertRecoverySession();
    if (!recovery.ok) {
      applyRouteDecision({ action: "redirect", to: "/forgot-password" });
    }
  },
  component: UpdatePasswordPage,
  head: () => ({
    meta: [
      { title: "Update password — NotYourManga" },
      {
        name: "description",
        content: "Choose a new password for your NotYourManga account.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

function UpdatePasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || !confirmPassword || pending) return;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await updatePasswordAfterRecovery({
        data: { password, confirmPassword },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      queryClient.clear();
      await router.invalidate();
      await navigate({
        to: "/sign-in",
        search: {
          redirect: undefined,
          error: undefined,
          message: "password-updated",
        },
      });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-0 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16">
        <section className="mx-auto w-full max-w-md lg:mx-0 lg:pt-8">
          <Link
            to="/forgot-password"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Request a new link
          </Link>

          <div className="mt-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Choose a new password
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter a new password for your account. You&apos;ll sign in again
              afterward.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                New password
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
                  aria-label={showPassword ? "Hide password" : "Show password"}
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

            <div className="space-y-1.5">
              <label
                htmlFor="confirmPassword"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Confirm password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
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
              {pending ? "Updating…" : "Update password"}
            </button>
          </form>
        </section>

        <aside className="relative hidden overflow-hidden rounded-2xl border border-border bg-surface lg:block">
          <img
            src={cover}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent" />
          <div className="relative flex h-full flex-col justify-end p-10">
            <span className="font-meta text-xs uppercase tracking-[0.2em] text-accent-soft">
              NotYourManga
            </span>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-foreground">
              Secure your account.
            </h2>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              After updating, you&apos;ll be signed out everywhere and can sign
              in with your new password.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
