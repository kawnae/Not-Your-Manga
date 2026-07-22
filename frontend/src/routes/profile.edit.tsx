import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Save } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useAuth, signIn } from "@/lib/auth";

export const Route = createFileRoute("/profile/edit")({
  head: () => ({
    meta: [
      { title: "Edit Profile — Kanso" },
      {
        name: "description",
        content:
          "Update your Kanso profile, display name, bio, and reading preferences.",
      },
      { property: "og:title", content: "Edit Profile — Kanso" },
      {
        property: "og:description",
        content: "Manage your Kanso profile settings.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditProfilePage,
});

function EditProfilePage() {
  const { user, mounted } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("Reader since 2022 · Tokyo");
  const [location, setLocation] = useState("Tokyo");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (mounted && !user) {
      navigate({ to: "/sign-in" });
      return;
    }
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [mounted, user, navigate]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    signIn({ name, email });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <button
          onClick={() => navigate({ to: "/library" })}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          Back to library
        </button>

        <header className="mt-6">
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Edit Profile
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Update how you appear across Kanso.
          </p>
        </header>

        <section className="mt-8 rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="flex items-center gap-5">
            <div
              aria-hidden
              className="grid h-20 w-20 shrink-0 place-items-center rounded-full font-display text-2xl font-semibold text-primary-foreground"
              style={{
                background:
                  "linear-gradient(135deg, oklch(0.474 0.075 173), oklch(0.63 0.11 170))",
              }}
            >
              {(name[0] || "?").toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold">
                {name || "Your name"}
              </p>
              <p className="mt-0.5 truncate font-meta text-xs text-muted-foreground">
                {email || "you@example.com"}
              </p>
              <button
                type="button"
                className="mt-2 rounded-md border border-border bg-surface px-3 py-1 font-meta text-xs text-foreground transition hover:border-accent/40 hover:text-accent"
              >
                Change avatar
              </button>
            </div>
          </div>

          <form className="mt-8 grid gap-5 sm:grid-cols-2" onSubmit={onSubmit}>
            <Field label="Display name">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-base"
                placeholder="Your name"
                maxLength={32}
              />
            </Field>
            <Field label="Email">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                className="input-base"
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Location">
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="input-base"
                placeholder="City, Country"
              />
            </Field>
            <Field label="Preferred language">
              <select className="input-base">
                <option>English</option>
                <option>日本語</option>
                <option>한국어</option>
                <option>中文</option>
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Bio">
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={3}
                  className="input-base resize-none py-2"
                  placeholder="A little about your reading taste…"
                  maxLength={160}
                />
              </Field>
              <p className="mt-1 text-right font-meta text-[11px] text-muted-foreground">
                {bio.length}/160
              </p>
            </div>

            <div className="sm:col-span-2 flex items-center justify-between gap-3 pt-2">
              <p className="font-meta text-xs text-muted-foreground">
                {saved ? "Saved." : "Changes save to this browser."}
              </p>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
              >
                <Save className="h-4 w-4" strokeWidth={1.5} />
                Save changes
              </button>
            </div>
          </form>
        </section>
      </main>

      <style>{`
        .input-base {
          height: 2.5rem;
          width: 100%;
          border-radius: 0.375rem;
          border: 1px solid hsl(var(--border, 0 0% 90%));
          background: var(--surface, transparent);
          padding-left: 0.75rem;
          padding-right: 0.75rem;
          font-size: 0.875rem;
          color: inherit;
        }
        .input-base:focus {
          outline: none;
          border-color: oklch(0.63 0.11 170);
          box-shadow: 0 0 0 2px oklch(0.63 0.11 170 / 0.25);
        }
      `}</style>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <div className="[&_input]:border-border [&_input]:bg-surface [&_input]:text-foreground [&_select]:border-border [&_select]:bg-surface [&_select]:text-foreground [&_textarea]:border-border [&_textarea]:bg-surface [&_textarea]:text-foreground">
        {children}
      </div>
    </label>
  );
}
