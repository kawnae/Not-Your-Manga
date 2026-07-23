import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Mail, Lock, ArrowLeft } from "lucide-react";
import { FaApple, FaGoogle } from "react-icons/fa";
import { SiteHeader } from "@/components/SiteHeader";
import { signIn } from "@/lib/auth";
import cover from "@/assets/covers/cover3.jpg";

export const Route = createFileRoute("/sign-in")({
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
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function SignInPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const navigate = useNavigate();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    signIn({ email });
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
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to sync your library, bookmarks, and reading progress
              across devices.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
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
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </label>
                <button
                  type="button"
                  className="text-xs text-muted-foreground transition hover:text-foreground"
                >
                  Forgot?
                </button>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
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
            </div>

            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-accent focus:ring-accent/25"
              />
              Keep me signed in
            </label>

            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              Sign in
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
                <FaGoogle className="h-4 w-4" aria-hidden />
                Google
              </button>
              <button
                type="button"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-background text-sm text-foreground transition hover:bg-surface"
              >
                <FaApple className="h-4 w-4" aria-hidden />
                Apple
              </button>
            </div>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            New to NotYourManga?{" "}
            <Link
              to="/sign-up"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Create an account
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
              NotYourManga
            </span>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-foreground">
              A quieter place to read manga.
            </h2>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              Pick up where you left off, track new chapters, and keep a
              personal library — free of noise and clutter.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
