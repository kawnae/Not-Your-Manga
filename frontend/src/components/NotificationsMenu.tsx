import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, BookPlus, RefreshCw, Check } from "lucide-react";
import { mangaList } from "@/lib/manga-data";

type Notification = {
  id: string;
  kind: "added" | "updated";
  mangaSlug: string;
  title: string;
  cover: string;
  chapter?: number;
  chapterTitle?: string;
  date: string;
  unread: boolean;
};

const initialNotifications: Notification[] = [
  {
    id: "n1",
    kind: "updated",
    mangaSlug: mangaList[1].slug,
    title: mangaList[1].title,
    cover: mangaList[1].cover,
    chapter: mangaList[1].latestChapter.number,
    chapterTitle: mangaList[1].latestChapter.title,
    date: "5 hours ago",
    unread: true,
  },
  {
    id: "n2",
    kind: "updated",
    mangaSlug: mangaList[5].slug,
    title: mangaList[5].title,
    cover: mangaList[5].cover,
    chapter: mangaList[5].latestChapter.number,
    chapterTitle: mangaList[5].latestChapter.title,
    date: "6 hours ago",
    unread: true,
  },
  {
    id: "n3",
    kind: "added",
    mangaSlug: mangaList[2].slug,
    title: mangaList[2].title,
    cover: mangaList[2].cover,
    date: "1 day ago",
    unread: true,
  },
  {
    id: "n4",
    kind: "updated",
    mangaSlug: mangaList[0].slug,
    title: mangaList[0].title,
    cover: mangaList[0].cover,
    chapter: mangaList[0].latestChapter.number,
    chapterTitle: mangaList[0].latestChapter.title,
    date: "2 days ago",
    unread: false,
  },
  {
    id: "n5",
    kind: "added",
    mangaSlug: mangaList[4].slug,
    title: mangaList[4].title,
    cover: mangaList[4].cover,
    date: "4 days ago",
    unread: false,
  },
];

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "added" | "updated">("all");
  const [items, setItems] = useState<Notification[]>(initialNotifications);
  const ref = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((n) => n.unread).length;
  const filtered =
    filter === "all" ? items : items.filter((n) => n.kind === filter);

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

  const markAllRead = () =>
    setItems((prev) => prev.map((n) => ({ ...n, unread: false })));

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
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="font-display text-sm font-semibold">
                Notifications
              </p>
              <p className="font-meta text-xs text-muted-foreground">
                {unreadCount > 0
                  ? `${unreadCount} new updates`
                  : "You're all caught up"}
              </p>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1 font-meta text-xs text-accent transition hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
            >
              <Check className="h-3 w-3" strokeWidth={2} />
              Mark all read
            </button>
          </div>

          <div className="flex gap-1 border-b border-border px-3 py-2">
            {(["all", "updated", "added"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-md px-2.5 py-1 font-meta text-xs capitalize transition ${
                  filter === k
                    ? "bg-surface text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {k === "all"
                  ? "All"
                  : k === "updated"
                    ? "New chapters"
                    : "New series"}
              </button>
            ))}
          </div>

          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {filtered.length === 0 && (
              <li className="px-4 py-10 text-center font-meta text-sm text-muted-foreground">
                Nothing here yet.
              </li>
            )}
            {filtered.map((n) => (
              <li key={n.id}>
                <Link
                  to="/manga/$slug"
                  params={{ slug: n.mangaSlug }}
                  onClick={() => setOpen(false)}
                  className="group grid grid-cols-[40px_1fr_auto] items-start gap-3 px-4 py-3 transition hover:bg-surface"
                >
                  <img
                    src={n.cover}
                    alt=""
                    width={80}
                    height={106}
                    loading="lazy"
                    className="h-13 w-10 rounded-sm object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {n.kind === "updated" ? (
                        <RefreshCw
                          className="h-3 w-3 text-accent"
                          strokeWidth={2}
                        />
                      ) : (
                        <BookPlus
                          className="h-3 w-3 text-accent"
                          strokeWidth={2}
                        />
                      )}
                      <span className="font-meta text-[11px] uppercase tracking-wider text-muted-foreground">
                        {n.kind === "updated" ? "New chapter" : "New series"}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-display text-sm font-medium text-foreground group-hover:text-accent">
                      {n.title}
                    </p>
                    <p className="mt-0.5 truncate font-meta text-xs text-muted-foreground">
                      {n.kind === "updated"
                        ? `Ch. ${n.chapter} · ${n.chapterTitle}`
                        : "Added to the library"}
                    </p>
                    <p className="mt-1 font-meta text-[11px] text-muted-foreground">
                      {n.date}
                    </p>
                  </div>
                  {n.unread && (
                    <span
                      aria-label="Unread"
                      className="mt-1.5 inline-block h-2 w-2 rounded-full bg-accent"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>

          <div className="border-t border-border px-4 py-2 text-center">
            <a
              href="#"
              className="font-meta text-xs text-accent transition hover:underline"
            >
              View all notifications
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
