import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";

import { BrandLogo } from "./BrandLogo";
import { BrandWordmark } from "./BrandWordmark";
import { LiquidGlassHeaderSurface } from "./LiquidGlassHeaderSurface";
import { NavSignInLink } from "./NavSignInLink";
import { MangaLiveSearch } from "./search/MangaLiveSearch";
import { ThemeToggle } from "./ThemeToggle";
import { UserMenu } from "./UserMenu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { useAuth } from "@/lib/auth";

export function SiteHeader() {
  const { user } = useAuth();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <header className="nym-site-header sticky top-0 z-30 w-full overflow-visible">
      <LiquidGlassHeaderSurface />

      <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 overflow-visible px-4 py-3 sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center justify-self-start">
          <Link
            to="/"
            aria-label="NotYourManga home"
            className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <BrandLogo size={40} />
            <BrandWordmark
              decorative
              lockup
              className="hidden text-[1.625rem] text-[var(--nav-foreground)] sm:inline"
            />
          </Link>
        </div>

        <div className="min-w-0 justify-self-center md:w-full md:max-w-md lg:max-w-lg">
          <div className="hidden md:block">
            <MangaLiveSearch />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-self-end gap-6">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--nav-control-radius)] text-[var(--nav-foreground)] transition hover:bg-[var(--nav-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
            aria-label="Search manga"
            onClick={() => setMobileSearchOpen(true)}
          >
            <Search className="size-5" />
          </button>
          <ThemeToggle className="text-[var(--nav-foreground)]" />
          {user ? (
            <UserMenu
              user={user}
              className="h-10 rounded-[var(--nav-control-radius)]"
            />
          ) : (
            <NavSignInLink />
          )}
        </div>
      </div>

      <Dialog open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}>
        <DialogContent className="top-4 max-h-[min(90vh,40rem)] w-[calc(100%-1.5rem)] max-w-lg translate-y-0 gap-3 overflow-y-auto p-4 sm:top-8 sm:rounded-xl">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="font-display text-lg">
              Search manga
            </DialogTitle>
          </DialogHeader>
          <MangaLiveSearch
            size="page"
            autoFocus
            portal={false}
            onClose={() => setMobileSearchOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </header>
  );
}
