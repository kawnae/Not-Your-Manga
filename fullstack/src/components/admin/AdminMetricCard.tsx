import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function AdminMetricCard({
  label,
  value,
  context,
  icon: Icon,
  className,
}: {
  label: string;
  value: string;
  context: string;
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-soft",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-foreground">
            {value}
          </p>
          <p className="mt-1 font-meta text-xs text-muted-foreground">
            {context}
          </p>
        </div>
        <span className="grid h-9 w-9 place-items-center rounded-md bg-surface text-primary">
          <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </span>
      </div>
    </article>
  );
}
