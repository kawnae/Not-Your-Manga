import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Save } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import {
  checkUsernameAvailability,
  updateCurrentUserProfile,
} from "@/lib/auth.functions";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";
import { cn } from "@/lib/utils";
import { ProfileMediaSettings } from "./ProfileMediaSettings";

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

export function ProfileSettingsPanel() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [usernameHint, setUsernameHint] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username ?? "");
    setEmail(user.email);
  }, [user]);

  async function onUsernameBlur() {
    if (!username.trim() || username === user?.username) {
      setUsernameHint(null);
      return;
    }

    const result = await checkUsernameAvailability({ data: { username } });
    setUsernameHint(
      result.available
        ? { tone: "ok", text: "Username is available." }
        : {
            tone: "error",
            text: result.reason ?? "That username is taken",
          },
    );
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!username.trim() || pending) return;

    setPending(true);
    setError(null);
    setSaved(false);

    try {
      const result = await updateCurrentUserProfile({ data: { username } });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setUsername(result.user.username ?? "");
      setEmail(result.user.email);
      setUsernameHint(null);
      setSaved(true);
      await queryClient.invalidateQueries();
      invalidateRouteAccessCache();
      await router.invalidate();
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError("Could not save your profile. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-md border border-border bg-card p-5 sm:p-7">
      <div className="flex items-center gap-5">
        <div
          aria-hidden
          className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-sm border-2 border-border text-2xl font-semibold text-foreground"
          style={{
            background:
              "linear-gradient(135deg, color-mix(in oklab, var(--foreground) 12%, var(--panel)), var(--panel))",
          }}
        >
          {user?.initial ?? "?"}
          {user ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
              onError={(event) => event.currentTarget.remove()}
            />
          ) : null}
        </div>
        <div className="min-w-0">
          <p className="text-lg font-semibold">
            {username ? `@${username}` : "Choose a username"}
          </p>
          <p className="mt-0.5 truncate font-meta text-xs text-muted-foreground">
            {email || "you@example.com"}
          </p>
        </div>
      </div>

      <form className="mt-8 grid gap-5 sm:grid-cols-2" onSubmit={onSubmit}>
        <Field label="Username" htmlFor="settings-username">
          <Input
            id="settings-username"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              setUsernameHint(null);
            }}
            onBlur={() => void onUsernameBlur()}
            placeholder="tracker_01"
            autoComplete="username"
            required
            aria-invalid={usernameHint?.tone === "error" || undefined}
            aria-describedby={
              usernameHint ? "settings-username-hint" : undefined
            }
            className="h-10 border-border bg-background shadow-none"
          />
          {usernameHint ? (
            <p
              id="settings-username-hint"
              className={cn(
                "mt-1 font-meta text-xs",
                usernameHint.tone === "ok"
                  ? "text-foreground"
                  : "text-destructive",
              )}
            >
              {usernameHint.text}
            </p>
          ) : null}
        </Field>

        <div className="sm:col-span-2">
          <Field label="Email" htmlFor="settings-email">
            <Input
              id="settings-email"
              value={email}
              type="email"
              placeholder="you@example.com"
              disabled
              readOnly
              className="h-10 border-border bg-background shadow-none"
            />
          </Field>
          <p className="mt-1 font-meta text-xs text-muted-foreground">
            Email stays private in your account settings.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 sm:col-span-2">
          <p
            role={error ? "alert" : undefined}
            className={cn(
              "font-meta text-xs",
              error
                ? "text-destructive"
                : saved
                  ? "text-foreground"
                  : "text-muted-foreground",
            )}
          >
            {error
              ? error
              : saved
                ? "Saved."
                : "Updates apply to your signed-in account."}
          </p>
          <Button
            type="submit"
            disabled={pending}
            className="h-10 border border-panel-border bg-foreground text-background shadow-none hover:bg-foreground/90 hover:text-background disabled:bg-muted disabled:text-muted-foreground"
          >
            <Save className="size-4" strokeWidth={1.5} />
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
      {user ? <ProfileMediaSettings user={user} /> : null}
    </section>
  );
}
