import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

type Kind = "avatar" | "cover";

function MediaControl({ user, kind }: { user: AuthUser; kind: Kind }) {
  const label = kind === "avatar" ? "Avatar" : "Profile cover";
  const [revision, setRevision] = useState<string>("initial");
  const [available, setAvailable] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const source = `${kind === "avatar" ? user.avatarUrl : user.profileCoverUrl}?v=${encodeURIComponent(revision)}`;

  useEffect(() => {
    setAvailable(true);
    setRevision("initial");
  }, [user.id]);

  async function upload(file: File) {
    setPending(true);
    setMessage(null);
    const data = new FormData();
    data.set("file", file);
    try {
      const response = await fetch(`/media/profile/${kind}`, {
        method: "POST",
        body: data,
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
        revision?: string;
      };
      if (!response.ok || !result.ok) {
        setMessage(
          result.error ?? `Could not update your ${label.toLowerCase()}.`,
        );
        return;
      }
      setAvailable(true);
      setRevision(result.revision ?? String(Date.now()));
      window.dispatchEvent(
        new CustomEvent("nym:profile-media-changed", {
          detail: {
            kind,
            available: true,
            revision: result.revision ?? String(Date.now()),
          },
        }),
      );
      setMessage(`${label} updated.`);
    } catch {
      setMessage(`Could not update your ${label.toLowerCase()}.`);
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/media/profile/${kind}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !result.ok) {
        setMessage(
          result.error ?? `Could not remove your ${label.toLowerCase()}.`,
        );
        return;
      }
      setAvailable(false);
      window.dispatchEvent(
        new CustomEvent("nym:profile-media-changed", {
          detail: { kind, available: false, revision: String(Date.now()) },
        }),
      );
      setMessage(`${label} removed.`);
    } catch {
      setMessage(`Could not remove your ${label.toLowerCase()}.`);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "relative overflow-hidden border border-border bg-background",
          kind === "avatar"
            ? "grid size-24 place-items-center rounded-full"
            : "h-28 w-full rounded-md sm:h-36",
        )}
      >
        {kind === "avatar" ? (
          <span className="text-2xl font-semibold">{user.initial}</span>
        ) : (
          <ImageIcon
            aria-hidden
            className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.5}
          />
        )}
        {available ? (
          <img
            src={source}
            alt=""
            className="absolute inset-0 size-full object-cover"
            onError={() => setAvailable(false)}
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted",
            pending && "pointer-events-none opacity-50",
          )}
        >
          <Upload className="size-3.5" strokeWidth={1.5} />
          {available ? "Replace" : "Upload"} {label.toLowerCase()}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={pending}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        {available ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => void remove()}
            className="h-9 border-border bg-background text-xs shadow-none"
          >
            <Trash2 className="size-3.5" strokeWidth={1.5} />
            Remove
          </Button>
        ) : null}
      </div>
      <p
        role={message?.startsWith("Could not") ? "alert" : undefined}
        className={cn(
          "font-meta text-xs text-muted-foreground",
          message?.startsWith("Could not") && "text-destructive",
        )}
      >
        {message ??
          (kind === "avatar"
            ? "JPEG, PNG, or WebP. Up to 5 MB."
            : "JPEG, PNG, or WebP. At least 640 × 180 pixels, up to 10 MB.")}
      </p>
    </div>
  );
}

export function ProfileMediaSettings({ user }: { user: AuthUser }) {
  return (
    <div className="mt-8 grid gap-7 border-t border-border pt-7 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm font-semibold">Avatar</h2>
        <div className="mt-3">
          <MediaControl user={user} kind="avatar" />
        </div>
      </div>
      <div>
        <h2 className="text-sm font-semibold">Profile cover</h2>
        <div className="mt-3">
          <MediaControl user={user} kind="cover" />
        </div>
      </div>
    </div>
  );
}
