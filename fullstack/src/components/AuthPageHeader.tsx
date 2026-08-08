import { Link } from "@tanstack/react-router";

import { BrandLogo } from "./BrandLogo";
import { BrandWordmark } from "./BrandWordmark";

/** Minimal brand lockup for auth pages (no full site nav). */
export function AuthPageHeader() {
  return (
    <header className="relative w-full">
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-5 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label="NotYourManga home"
          className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <BrandLogo size={40} />
          <BrandWordmark
            decorative
            lockup
            className="text-[1.625rem] text-[var(--nav-foreground)]"
          />
        </Link>
      </div>
    </header>
  );
}
