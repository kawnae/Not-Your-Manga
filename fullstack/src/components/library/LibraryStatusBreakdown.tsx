import {
  LIBRARY_STATUS_META,
  LIBRARY_STATUS_ORDER,
  type LibraryProfileStats,
  type LibraryReadingStatus,
} from "@/features/library/library-profile";
import { cn } from "@/lib/utils";

export function LibraryStatusBreakdown({
  stats,
}: {
  stats: LibraryProfileStats;
}) {
  const counts = stats.statusCounts;
  const total = LIBRARY_STATUS_ORDER.reduce((sum, key) => sum + counts[key], 0);
  const pct = (n: number) => (total === 0 ? 0 : (n / total) * 100);

  return (
    <section className="flex h-full flex-col p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Reading status</h2>

      <div className="mt-5 flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
        {LIBRARY_STATUS_ORDER.map((key, i) =>
          counts[key] === 0 ? null : (
            <div
              key={key}
              className="library-bar-grow h-full"
              style={{
                width: `${pct(counts[key])}%`,
                backgroundColor: LIBRARY_STATUS_META[key].token,
                animationDelay: `${i * 80}ms`,
              }}
            />
          ),
        )}
      </div>

      <ul className="mt-6 space-y-1">
        {LIBRARY_STATUS_ORDER.map((key: LibraryReadingStatus) => {
          const count = counts[key];
          const empty = count === 0;
          return (
            <li
              key={key}
              className={cn(
                "flex items-center gap-3 border-b border-border/60 py-2.5 last:border-0",
                empty && "opacity-40",
              )}
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: LIBRARY_STATUS_META[key].token }}
              />
              <span className="flex-1 text-sm font-medium">
                {LIBRARY_STATUS_META[key].label}
              </span>
              <span className="w-14 text-right font-meta text-sm text-muted-foreground tabular-nums">
                {pct(count).toFixed(1)}%
              </span>
              <span className="w-12 text-right font-display text-base font-bold tabular-nums tracking-wide">
                {count}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
