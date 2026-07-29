import { Link } from "@tanstack/react-router";
import { User } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { BrandWordmark } from "./BrandWordmark";
import { ThemeToggle } from "./ThemeToggle";
import { UserMenu } from "./UserMenu";
import { useAuth } from "@/lib/auth";

export function SiteHeader() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4 shrink-0">
          <Link
            to="/"
            aria-label="NotYourManga home"
            className="flex items-center gap-2"
          >
            <BrandLogo size={36} />
            <BrandWordmark
              decorative
              lockup
              className="hidden text-[1.5rem] sm:inline"
            />
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
