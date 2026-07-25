import { Link } from "@tanstack/react-router";
import { Search, User } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationsMenu } from "./NotificationsMenu";
import { UserMenu } from "./UserMenu";
import { useAuth } from "@/lib/auth";

export function SiteHeader() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto grid max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4 shrink-0">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-primary-foreground font-display text-sm font-semibold">
              N
            </span>
            <span className="font-display text-lg font-semibold tracking-tight hidden sm:inline">
              NotYourManga
            </span>
          </Link>
        </div>

        <div className="flex justify-center min-w-0">
          <div className="relative w-full max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.5}
            />
            <input
              type="search"
              placeholder="Search manga, author, genre…"
              className="h-9 w-full rounded-md border border-border bg-surface pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationsMenu />
          <ThemeToggle />
          {user ? (
            <UserMenu user={user} />
          ) : (
            <Link
              to="/sign-in"
              search={{
                redirect: undefined,
                error: undefined,
                message: undefined,
              }}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm text-foreground transition hover:bg-surface"
            >
              <User className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
