import type { KeyboardEvent, ReactNode, Ref } from "react";
import { Search } from "lucide-react";

import { cn } from "@/lib/utils";

type MangaSearchFieldProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  onFocus?: () => void;
  label?: string;
  placeholder?: string;
  size?: "nav" | "page";
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  advancedSlot?: ReactNode;
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
  "aria-activedescendant"?: string;
  "aria-autocomplete"?: "list" | "none";
  role?: string;
  autoFocus?: boolean;
};

export function MangaSearchField({
  id,
  value,
  onChange,
  onKeyDown,
  onFocus,
  label = "Search manga",
  placeholder = "Search manga...",
  size = "nav",
  className,
  inputRef,
  advancedSlot,
  autoFocus,
  ...a11y
}: MangaSearchFieldProps) {
  const isNav = size === "nav";

  return (
    <div
      className={cn(
        "flex min-w-0 items-stretch border-0",
        isNav
          ? "h-10 rounded-[var(--nav-control-radius)] bg-[var(--nav-search)] text-[var(--nav-foreground)]"
          : "h-12 rounded-lg bg-background/90 text-foreground",
        className,
      )}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div
        className={cn(
          "flex shrink-0 items-center",
          isNav
            ? "pl-2.5 text-[var(--nav-foreground)]/55"
            : "pl-3.5 text-muted-foreground",
        )}
        aria-hidden="true"
      >
        <Search className={isNav ? "size-4" : "size-[1.125rem]"} />
      </div>
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={value}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className={cn(
          "min-w-0 flex-1 bg-transparent focus:outline-none",
          isNav
            ? "px-2 text-sm text-[var(--nav-foreground)] placeholder:text-[var(--nav-foreground)]/45"
            : "px-3 text-base text-foreground placeholder:text-muted-foreground sm:text-sm",
        )}
        {...a11y}
      />
      {advancedSlot ? (
        <div className="flex shrink-0 items-center pr-1">{advancedSlot}</div>
      ) : null}
    </div>
  );
}
