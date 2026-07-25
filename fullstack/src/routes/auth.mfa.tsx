import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Shield } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import {
  challengeTotpFactor,
  getMfaChallengeContext,
  verifyTotpFactor,
} from "@/lib/auth/mfa.functions";
import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideMfaTransitionAccess,
  safeMfaReturnPath,
  SIGNED_OUT_ROUTE_ACCESS,
} from "@/lib/auth/route-access";
import cover from "@/assets/covers/cover2.jpg";

export const Route = createFileRoute("/auth/mfa")({
  validateSearch: (search: Record<string, unknown>) => ({
    next: typeof search.next === "string" ? search.next : undefined,
    mode:
      search.mode === "challenge" || search.mode === "enroll"
        ? search.mode
        : undefined,
  }),
  beforeLoad: async ({ context, search }) => {
    const state = (context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS).state;
    applyRouteDecision(decideMfaTransitionAccess(state));

    const ctx = await getMfaChallengeContext();
    if (!ctx.ok) {
      throw redirect({
        to: "/sign-in",
        search: {
          redirect: undefined,
          error: "auth",
          message: undefined,
        },
      });
    }

    if (ctx.currentLevel === "aal2") {
      const next = safeMfaReturnPath(search.next, "/library");
      throw redirect({ href: next });
    }

    const nextPath = safeMfaReturnPath(search.next, "/library");
    const isAdminPath = nextPath === "/admin" || nextPath.startsWith("/admin/");

    if (search.mode === "enroll" || (ctx.factors.length === 0 && isAdminPath)) {
      throw redirect({
        to: "/settings/security",
        search: { enroll: "1" },
      });
    }

    if (ctx.factors.length === 0) {
      throw redirect({
        to: "/settings/security",
        search: { enroll: "1" },
      });
    }

    return { mfaFactors: ctx.factors };
  },
  component: MfaChallengePage,
  head: () => ({
    meta: [
      { title: "Verify authenticator — NotYourManga" },
      {
        name: "description",
        content: "Enter your authenticator code to continue.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});

function MfaChallengePage() {
  const { next } = Route.useSearch();
  const { mfaFactors } = Route.useRouteContext() as {
    mfaFactors: { id: string; friendlyName: string | null }[];
  };
  const [selectedFactorId, setSelectedFactorId] = useState(
    mfaFactors[0]?.id ?? "",
  );
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();

  const selected =
    mfaFactors.find((factor) => factor.id === selectedFactorId) ??
    mfaFactors[0];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || pending) return;

    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setError("Enter the 6-digit authenticator code.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const challenge = await challengeTotpFactor({
        data: { factorId: selected.id },
      });
      if (!challenge.ok) {
        setError(challenge.error);
        return;
      }

      const verified = await verifyTotpFactor({
        data: {
          factorId: selected.id,
          challengeId: challenge.challengeId,
          code: trimmed,
        },
      });
      if (!verified.ok) {
        setError(verified.error);
        return;
      }

      await router.invalidate();
      const destination = safeMfaReturnPath(next, "/library");
      await navigate({ href: destination });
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
            to="/sign-in"
            search={{
              redirect: undefined,
              error: undefined,
              message: undefined,
            }}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
            Back to sign in
          </Link>

          <div className="mt-8">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-surface">
              <Shield className="h-5 w-5 text-foreground" strokeWidth={1.5} />
            </div>
            <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Authenticator check
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter the 6-digit code from your authenticator app to continue.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            {mfaFactors.length > 1 ? (
              <fieldset className="space-y-2">
                <legend className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Authenticator
                </legend>
                <div className="space-y-2">
                  {mfaFactors.map((factor) => (
                    <label
                      key={factor.id}
                      className="flex cursor-pointer items-center gap-3 rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-foreground has-[:checked]:border-accent"
                    >
                      <input
                        type="radio"
                        name="mfa-factor"
                        value={factor.id}
                        checked={selected?.id === factor.id}
                        onChange={() => setSelectedFactorId(factor.id)}
                        className="h-4 w-4 border-border text-accent focus:ring-accent/25"
                      />
                      <span className="truncate">
                        {factor.friendlyName || "Authenticator"}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : selected?.friendlyName ? (
              <p className="text-sm text-muted-foreground">
                Using {selected.friendlyName}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="otp"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Verification code
              </label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                required
                className="h-11 w-full rounded-md border border-border bg-surface px-3 font-meta text-sm tracking-[0.3em] text-foreground placeholder:tracking-[0.3em] placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              />
            </div>

            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending || code.length !== 6 || !selected}
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {pending ? "Verifying…" : "Verify and continue"}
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
              One more step.
            </h2>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              Multi-factor authentication keeps your library and account safer.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
