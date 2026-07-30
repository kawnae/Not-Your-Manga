import type { ReactNode } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { cn } from "@/lib/utils";

export function PublicPageShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-screen flex-col bg-transparent text-foreground",
        className,
      )}
    >
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
