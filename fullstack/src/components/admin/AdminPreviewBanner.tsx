import { cn } from "@/lib/utils";

export function AdminPreviewBanner({ className }: { className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "border-b border-border bg-surface px-4 py-2 text-center font-meta text-xs text-muted-foreground sm:px-6",
        className,
      )}
    >
      Admin UI preview — trusted admin authorization is not connected yet.
    </div>
  );
}
