import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  UserRoundPen,
  Heart,
  BookOpen,
  CheckCircle2,
  History,
  FolderOpen,
  Rss,
  Bell,
  MessageSquare,
  Upload,
  ArrowLeftRight,
  Settings,
  LogOut,
} from "lucide-react";
import { signOut } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth";

const menuItems: {
  label: string;
  icon: typeof Heart;
  to: "/library";
  search: { tab: string | undefined };
}[] = [
  {
    label: "Edit Profile",
    icon: UserRoundPen,
    to: "/library",
    search: { tab: "edit-profile" },
  },
  {
    label: "Following Titles",
    icon: Heart,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Reading",
    icon: BookOpen,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Completed",
    icon: CheckCircle2,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Read History",
    icon: History,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Collections",
    icon: FolderOpen,
    to: "/library",
    search: { tab: undefined },
  },
  { label: "Feed", icon: Rss, to: "/library", search: { tab: undefined } },
  {
    label: "Notifications",
    icon: Bell,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Comments",
    icon: MessageSquare,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Uploaded Chapters",
    icon: Upload,
    to: "/library",
    search: { tab: undefined },
  },
  {
    label: "Import / Export",
    icon: ArrowLeftRight,
    to: "/library",
    search: { tab: undefined },
  },
];

export function UserMenu({ user }: { user: AuthUser }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await signOut({ data: { scope: "local" } });
      setOpen(false);
      queryClient.clear();
      await router.invalidate();
      await navigate({ to: "/" });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-2 pr-2.5 text-sm text-foreground transition hover:bg-surface"
      >
        <span
          aria-hidden
          className="grid h-6 w-6 place-items-center rounded-full font-display text-[11px] font-semibold text-primary-foreground"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.474 0.075 173), oklch(0.63 0.11 170))",
          }}
        >
          {user.initial}
        </span>
        <span className="hidden max-w-[8rem] truncate sm:inline">
          {user.displayName || user.username || "Reader"}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-muted-foreground"
          strokeWidth={1.5}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-64 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="border-b border-border px-3 py-3">
            <p className="truncate font-display text-sm font-semibold text-foreground">
              {user.displayName || user.username || "Reader"}
            </p>
            <p className="truncate font-meta text-xs text-muted-foreground">
              {user.username ? `@${user.username}` : user.email}
            </p>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto p-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    search={item.search}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-md px-3 py-2 font-meta text-sm text-muted-foreground transition hover:bg-surface hover:text-foreground"
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                to="/settings/security"
                search={{ enroll: undefined }}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-md px-3 py-2 font-meta text-sm text-muted-foreground transition hover:bg-surface hover:text-foreground"
              >
                <Settings className="h-4 w-4" strokeWidth={1.5} />
                <span className="truncate">Settings</span>
              </Link>
            </li>
          </ul>
          <div className="border-t border-border p-1">
            <button
              type="button"
              onClick={() => {
                void handleSignOut();
              }}
              disabled={pending}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left font-meta text-sm text-muted-foreground transition hover:bg-surface hover:text-foreground disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              {pending ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
