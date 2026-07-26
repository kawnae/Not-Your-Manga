import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  BookOpen,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Upload,
  Users,
  ExternalLink,
} from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";

import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { signOut } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth";
import { ADMIN_NAV, ADMIN_PAGE_TITLES } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

const iconMap = {
  overview: LayoutDashboard,
  manga: BookOpen,
  chapters: Files,
  uploads: Upload,
  comments: MessageSquare,
  users: Users,
} as const;

function NavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1 px-3">
      {ADMIN_NAV.map((item) => {
        const Icon = iconMap[item.icon];
        const active =
          item.to === "/admin"
            ? pathname === "/admin"
            : pathname === item.to || pathname.startsWith(`${item.to}/`);

        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "inline-flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-surface hover:text-foreground",
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-2.5 px-5 py-4">
      <span className="grid h-8 w-8 place-items-center rounded-md bg-primary font-display text-sm font-semibold text-primary-foreground">
        N
      </span>
      <div className="min-w-0">
        <p className="truncate font-display text-sm font-semibold tracking-tight text-foreground">
          NotYourManga
        </p>
        <p className="font-meta text-[11px] uppercase tracking-wider text-muted-foreground">
          Admin
        </p>
      </div>
    </div>
  );
}

function SidebarFooter({
  user,
  onNavigate,
}: {
  user: AuthUser;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    try {
      await signOut({ data: { scope: "local" } });
      queryClient.clear();
      await router.invalidate();
      await navigate({ to: "/" });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-auto space-y-3 border-t border-border p-4">
      <nav
        aria-label="Legal"
        className="flex flex-wrap gap-3 px-2 font-meta text-xs text-muted-foreground"
      >
        <Link
          to="/privacy"
          onClick={onNavigate}
          className="hover:text-foreground"
        >
          Privacy
        </Link>
        <Link
          to="/terms"
          onClick={onNavigate}
          className="hover:text-foreground"
        >
          Terms
        </Link>
        <Link
          to="/cookies"
          onClick={onNavigate}
          className="hover:text-foreground"
        >
          Cookies
        </Link>
        <Link
          to="/copyright"
          onClick={onNavigate}
          className="hover:text-foreground"
        >
          Copyright
        </Link>
        <Link
          to="/settings/security"
          search={{ enroll: undefined }}
          onClick={onNavigate}
          className="hover:text-foreground"
        >
          Account
        </Link>
      </nav>
      <Link
        to="/"
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
        className="inline-flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition hover:bg-surface hover:text-foreground"
      >
        <ExternalLink className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        View public website
      </Link>
      <div className="flex items-center justify-between gap-2 px-2">
        <span className="font-meta text-xs text-muted-foreground">Theme</span>
        <ThemeToggle />
      </div>
      <div className="rounded-md border border-border bg-background px-3 py-2">
        <p className="truncate font-display text-sm font-medium text-foreground">
          {user.displayName || user.username || "Reader"}
        </p>
        <p className="truncate font-meta text-xs text-muted-foreground">
          {user.username ? `@${user.username}` : user.email}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full justify-start"
        disabled={pending}
        onClick={() => {
          void handleSignOut();
        }}
      >
        <LogOut className="h-4 w-4" strokeWidth={1.5} />
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}

export function AdminShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const title = ADMIN_PAGE_TITLES[pathname] ?? "Admin";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col border-r border-border bg-card lg:flex">
          <SidebarBrand />
          <Separator />
          <div className="flex-1 overflow-y-auto py-4">
            <NavLinks pathname={pathname} />
          </div>
          <SidebarFooter user={user} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="min-h-11 min-w-11 lg:hidden"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="h-4 w-4" strokeWidth={1.5} />
              </Button>
              <div className="min-w-0 flex-1">
                <p className="font-meta text-[11px] uppercase tracking-wider text-muted-foreground">
                  Admin portal
                </p>
                <h2 className="truncate font-display text-lg font-semibold tracking-tight">
                  {title}
                </h2>
              </div>
              <div className="hidden items-center gap-2 md:flex">
                <div className="relative">
                  <input
                    type="search"
                    placeholder="Search catalog…"
                    aria-label="Search catalog"
                    className="h-11 w-52 rounded-md border border-border bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 lg:w-64"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="min-h-11 min-w-11"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" strokeWidth={1.5} />
                </Button>
              </div>
              <span
                aria-hidden
                className="grid h-9 w-9 place-items-center rounded-full font-display text-[11px] font-semibold text-primary-foreground"
                style={{
                  background:
                    "linear-gradient(135deg, oklch(0.474 0.075 173), oklch(0.63 0.11 170))",
                }}
              >
                {user.initial}
              </span>
            </div>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </main>
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[280px] p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Admin navigation</SheetTitle>
          </SheetHeader>
          <div className="flex h-full flex-col">
            <SidebarBrand />
            <Separator />
            <div className="flex-1 overflow-y-auto py-4">
              <NavLinks
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
            <SidebarFooter
              user={user}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Toaster />
    </div>
  );
}
