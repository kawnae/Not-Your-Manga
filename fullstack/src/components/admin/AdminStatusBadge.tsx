import { cn } from "@/lib/utils";

const toneClasses = {
  neutral: "bg-surface text-muted-foreground border-border",
  success: "bg-accent-soft/30 text-foreground border-accent-soft/40",
  warning: "bg-surface text-foreground border-border",
  danger: "bg-destructive/10 text-destructive border-destructive/25",
} as const;

export function AdminStatusBadge({
  label,
  tone = "neutral",
  className,
}: {
  label: string;
  tone?: keyof typeof toneClasses;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 font-meta text-[11px] uppercase tracking-wider",
        toneClasses[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}
