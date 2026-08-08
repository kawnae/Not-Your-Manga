import {
  LIBRARY_TYPE_META,
  LIBRARY_TYPE_ORDER,
  type LibraryComicType,
  type LibraryProfileStats,
} from "@/features/library/library-profile";
import { cn } from "@/lib/utils";

const R = 52;
const STROKE = 22;
const C = 2 * Math.PI * R;

export function LibraryTypeBreakdown({
  stats,
}: {
  stats: LibraryProfileStats;
}) {
  const counts = stats.typeCounts;
  const total = LIBRARY_TYPE_ORDER.reduce((sum, key) => sum + counts[key], 0);

  let offset = 0;
  const arcs = LIBRARY_TYPE_ORDER.map((key) => {
    const count = counts[key];
    const frac = total === 0 ? 0 : count / total;
    const arc = { key, count, frac, dash: frac * C, offset };
    offset += frac * C;
    return arc;
  });

  return (
    <section className="flex h-full flex-col p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Type mix</h2>

      <div className="mt-6 flex justify-center">
        <div className="relative">
          <svg
            viewBox="0 0 140 140"
            className="size-40 -rotate-90"
            role="img"
            aria-label="Type mix"
          >
            <circle
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke="var(--border)"
              strokeWidth={STROKE}
            />
            {arcs.map((a) =>
              a.count === 0 ? null : (
                <circle
                  key={a.key}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={LIBRARY_TYPE_META[a.key].token}
                  strokeWidth={STROKE}
                  strokeDasharray={`${a.dash} ${C - a.dash}`}
                  strokeDashoffset={-a.offset}
                />
              ),
            )}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-xl font-bold tabular-nums tracking-wide">
              {total}
            </span>
            <span className="font-meta text-[0.625rem] tracking-[0.14em] text-muted-foreground uppercase">
              titles
            </span>
          </div>
        </div>
      </div>

      <ul className="mt-6 space-y-1">
        {LIBRARY_TYPE_ORDER.map((key: LibraryComicType) => {
          const count = counts[key];
          const pct = total === 0 ? 0 : (count / total) * 100;
          return (
            <li
              key={key}
              className={cn(
                "flex items-center gap-3 border-b border-border/60 py-2 last:border-0",
                count === 0 && "opacity-40",
              )}
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: LIBRARY_TYPE_META[key].token }}
              />
              <span className="flex-1 text-sm font-medium">
                {LIBRARY_TYPE_META[key].label}
              </span>
              <span className="w-14 text-right font-meta text-sm text-muted-foreground tabular-nums">
                {pct.toFixed(1)}%
              </span>
              <span className="w-10 text-right font-display text-base font-bold tabular-nums tracking-wide">
                {count}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
