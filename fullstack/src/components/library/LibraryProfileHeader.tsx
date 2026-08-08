import { LibraryStatsRow } from "@/components/library/LibraryStatsRow";
import type { LibraryProfileStats } from "@/features/library/library-profile";
import type { AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

function ProfileInitial({
  initial,
  className,
}: {
  initial: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full border-2 border-border bg-panel font-semibold text-foreground",
        className,
      )}
      style={{
        background:
          "linear-gradient(135deg, color-mix(in oklab, var(--foreground) 12%, var(--panel)), var(--panel))",
      }}
    >
      {initial}
    </div>
  );
}

export function LibraryProfileHeader({
  user,
  stats,
}: {
  user: AuthUser;
  stats: LibraryProfileStats;
}) {
  return (
    <header className="relative">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div className="flex flex-col gap-6 pb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="flex items-center gap-4 sm:gap-5">
            <ProfileInitial
              initial={user.initial}
              className="size-20 text-xl sm:size-24 sm:text-2xl"
            />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold sm:text-3xl">
                {user.username ?? "Choose a username"}
              </h1>
            </div>
          </div>

          <div className="flex flex-col items-start lg:items-end">
            <LibraryStatsRow stats={stats} />
          </div>
        </div>
      </div>
    </header>
  );
}
