import {
  formatRelativeReadAt,
  type LibraryProfileStats,
} from "@/features/library/library-profile";
import type { LibraryActivity } from "@/features/tracker/tracker.types";

function formatMemberSince(iso: string | null): string {
  if (!iso) return "Unavailable";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unavailable";

  return date.toLocaleDateString("en-AU", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function LibraryActivityMeta({
  activity,
  stats,
}: {
  activity: LibraryActivity;
  stats: LibraryProfileStats;
}) {
  const t = stats.totals;

  const totals = [
    { label: "Comments written", value: t.comments.toLocaleString() },
    { label: "Ratings", value: activity.ratingsCount.toLocaleString() },
    {
      label: "Chapters read",
      value: activity.chaptersReadLifetime.toLocaleString(),
    },
  ];

  const activityMeta = [
    {
      label: "Last read",
      value: stats.lastReadAt
        ? formatRelativeReadAt(stats.lastReadAt)
        : "No reading activity yet",
    },
    {
      label: "Member since",
      value: formatMemberSince(activity.memberSince),
    },
  ];

  return (
    <section className="flex h-full flex-col p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Activities</h2>

      <dl className="mt-5 space-y-1">
        {totals.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between border-b border-border/60 py-2.5 last:border-0"
          >
            <dt className="text-sm text-muted-foreground">{row.label}</dt>
            <dd className="font-display text-base font-bold tabular-nums tracking-wide">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      <dl className="mt-6 space-y-1">
        {activityMeta.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-4 py-1.5"
          >
            <dt className="font-meta text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase">
              {row.label}
            </dt>
            <dd className="text-right text-sm font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
