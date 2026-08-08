import type { LibraryProfileStats } from "@/features/library/library-profile";

const itemsFrom = (stats: LibraryProfileStats) =>
  [
    { label: "Titles", value: stats.totals.titles },
    { label: "Reading", value: stats.totals.reading },
    { label: "Completed", value: stats.totals.completed },
    { label: "Comments", value: stats.totals.comments },
  ] as const;

export function LibraryStatsRow({ stats }: { stats: LibraryProfileStats }) {
  const items = itemsFrom(stats);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 lg:flex lg:gap-8">
      {items.map((item) => (
        <div key={item.label} className="lg:text-right">
          <dd className="font-display text-2xl leading-none font-bold tabular-nums tracking-wide">
            {item.value.toLocaleString()}
          </dd>
          <dt className="mt-1.5 font-meta text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase">
            {item.label}
          </dt>
        </div>
      ))}
    </dl>
  );
}
