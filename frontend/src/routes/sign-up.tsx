import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Mail, Lock, ArrowLeft, User } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { signIn } from "@/lib/auth";
import cover from "@/assets/covers/cover4.jpg";

export const Route = createFileRoute("/sign-up")({
  component: SignUpPage,
  head: () => ({
    meta: [
      { title: "Create account — Kanso" },
      {
        name: "description",
        content:
          "Create a free Kanso account to sync your library, bookmarks, and reading progress across devices.",
      },
      { property: "og:title", content: "Create account — Kanso" },
      {
        property: "og:description",
        content: "Join Kanso and start building your personal manga library.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SignUpPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const navigate = useNavigate();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    signIn({ name, email });
    navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-0 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16">
        {/* Left: form */}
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
              Create your account
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Free forever. Save your place, build a library, and get updates
              when new chapters arrive.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label
                htmlFor="name"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Display name
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Reader"
                  className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Email
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-md border border-border bg-surface pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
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
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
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

            <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-border text-accent focus:ring-accent/25"
              />
              <span>
                I agree to the{" "}
                <button
                  type="button"
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Terms of Service
                </button>{" "}
                and{" "}
                <button
                  type="button"
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Privacy Policy
                </button>
                .
              </span>
            </label>

            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              Create account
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

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface"
              >
                <GoogleIcon />
                Google
              </button>
              <button
                type="button"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface"
              >
                <AppleIcon />
                Apple
              </button>
            </div>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              to="/sign-in"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </section>

        {/* Right: quiet editorial panel */}
        <aside className="relative hidden overflow-hidden rounded-2xl border border-border bg-surface lg:block">
          <img
            src={cover}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent" />
          <div className="relative flex h-full flex-col justify-end p-10">
            <span className="font-meta text-xs uppercase tracking-[0.2em] text-accent-soft">
              Kanso — 簡素
            </span>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-foreground">
              Your manga, your pace.
            </h2>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              Track what you read, save what you love, and never lose your place
              — across any device.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.4-1.66 4.1-5.5 4.1-3.31 0-6-2.74-6-6.2s2.69-6.2 6-6.2c1.88 0 3.14.8 3.86 1.49l2.63-2.53C16.86 3.24 14.66 2.2 12 2.2 6.85 2.2 2.7 6.35 2.7 12s4.15 9.8 9.3 9.8c5.37 0 8.93-3.77 8.93-9.08 0-.61-.07-1.08-.15-1.52H12z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M16.365 1.43c0 1.14-.42 2.22-1.19 3.02-.83.86-2.15 1.5-3.24 1.42-.14-1.09.41-2.24 1.16-3.03.83-.9 2.24-1.55 3.27-1.41zM20.5 17.36c-.56 1.3-.83 1.88-1.55 3.03-1 1.6-2.4 3.6-4.15 3.61-1.55.02-1.95-1.02-4.05-1-2.1.01-2.54 1.02-4.09 1-1.75-.01-3.08-1.82-4.08-3.42C-.2 17.05-.5 12.15 1.6 9.55 3.1 7.7 5.36 6.6 7.5 6.6c2.18 0 3.55 1.2 5.36 1.2 1.76 0 2.83-1.2 5.36-1.2 1.9 0 3.94 1.05 5.38 2.86-4.72 2.6-3.95 9.35-3.1 7.9z" />
    </svg>
  );
}
