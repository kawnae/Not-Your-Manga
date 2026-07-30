import type { MouseEvent } from "react";
import { DarkInner } from "@theme-toggles/react";
import "@theme-toggles/react/styles/dark-inner.css";

import {
  getDocumentTheme,
  setThemePreferenceWithTransition,
  type Theme,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const next: Theme = getDocumentTheme() === "dark" ? "light" : "dark";
    void setThemePreferenceWithTransition(next, event);
  }

  return (
    <DarkInner
      duration={500}
      onClick={toggle}
      aria-label="Toggle color theme"
      title="Toggle color theme"
      className={cn(
        "inline-flex cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[1.5rem] text-muted-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    />
  );
}
