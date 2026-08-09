import { LibraryStatsRow } from "@/components/library/LibraryStatsRow";
import type { LibraryProfileStats } from "@/features/library/library-profile";
import type { AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { useState } from "react";

function ProfileInitial({
  initial,
  imageUrl,
  className,
}: {
  initial: string;
  imageUrl: string;
  className?: string;
}) {
  const [imageAvailable, setImageAvailable] = useState(true);
  return (
    <div
      aria-hidden
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-border bg-panel font-semibold text-foreground",
        className,
      )}
      style={{
        background:
          "linear-gradient(135deg, color-mix(in oklab, var(--foreground) 12%, var(--panel)), var(--panel))",
      }}
    >
      {initial}
      {imageAvailable ? (
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 size-full rounded-full object-cover"
          onError={() => setImageAvailable(false)}
        />
      ) : null}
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
  const [coverAvailable, setCoverAvailable] = useState(true);
  return (
    <header className="relative">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div className="relative h-28 overflow-hidden rounded-md bg-panel sm:h-36">
          {coverAvailable ? (
            <img
              src={user.profileCoverUrl}
              alt=""
              className="size-full object-cover"
              onError={() => setCoverAvailable(false)}
            />
          ) : null}
        </div>
        <div className="relative -mt-8 flex flex-col gap-6 px-3 pb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-8 sm:px-5">
          <div className="flex items-center gap-4 sm:gap-5">
            <ProfileInitial
              initial={user.initial}
              imageUrl={user.avatarUrl}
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
