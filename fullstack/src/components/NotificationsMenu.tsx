import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";

/**
 * There is no notifications backend yet — this always renders a truthful
 * empty state instead of fixture manga. Wire this up once a notifications
 * feature/table exists.
 */
export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unreadCount = 0;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="Notifications"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground transition hover:bg-surface"
      >
        <Bell className="h-4 w-4" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-meta text-[10px] font-semibold text-accent-foreground">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-soft"
        >
          <div className="border-b border-border px-4 py-3">
            <p className="font-display text-sm font-semibold">Notifications</p>
            <p className="font-meta text-xs text-muted-foreground">
              You&apos;re all caught up
            </p>
          </div>

          <div className="px-4 py-10 text-center font-meta text-sm text-muted-foreground">
            Nothing here yet.
          </div>
        </div>
      )}
    </div>
  );
}
