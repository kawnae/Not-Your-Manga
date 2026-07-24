import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AdminErrorState({
  title = "Something went wrong",
  description = "Could not load this section. Try again.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-border bg-card px-6 py-16 text-center",
        className,
      )}
    >
      <AlertCircle
        className="h-8 w-8 text-destructive"
        strokeWidth={1.5}
        aria-hidden
      />
      <h2 className="mt-4 font-display text-lg font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          className="mt-5 min-h-11"
          onClick={onRetry}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}
