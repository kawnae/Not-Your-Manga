import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListPlus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getOwnMangaCommunityState,
  removeOwnLibraryEntry,
  removeOwnRating,
  saveOwnLibraryEntry,
  saveOwnRating,
} from "@/features/tracker/tracker.functions";
import type { TrackingStatus } from "@/features/tracker/tracker.types";
import { useAuth } from "@/lib/auth";
import { catalogueQueryKeys } from "@/features/catalogue/catalogue.query-keys";

const STATUS_OPTIONS: Array<{ value: TrackingStatus; label: string }> = [
  { value: "reading", label: "Reading" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On-Hold" },
  { value: "plan_to_read", label: "Plan to Read" },
  { value: "dropped", label: "Dropped" },
];

export function MangaTrackerPanel({
  mangaId,
  slug,
}: {
  mangaId: string;
  slug: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = catalogueQueryKeys.community(user?.id ?? "", mangaId);
  const state = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: () => getOwnMangaCommunityState({ data: { mangaId } }),
  });
  const [status, setStatus] = useState<TrackingStatus>("plan_to_read");
  const [chapters, setChapters] = useState(0);
  const [volumes, setVolumes] = useState(0);

  useEffect(() => {
    if (!state.data?.libraryEntry) return;
    setStatus(state.data.libraryEntry.status);
    setChapters(state.data.libraryEntry.progressChapters);
    setVolumes(state.data.libraryEntry.progressVolumes);
  }, [state.data]);

  const save = useMutation({
    mutationFn: () =>
      saveOwnLibraryEntry({
        data: {
          mangaId,
          status,
          progressChapters: chapters,
          progressVolumes: volumes,
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: () => removeOwnLibraryEntry({ data: { mangaId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const rate = useMutation({
    mutationFn: (rating: number | null) =>
      rating == null
        ? removeOwnRating({ data: { mangaId } })
        : saveOwnRating({ data: { mangaId, rating } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  if (!user) {
    return (
      <Link
        to="/sign-in"
        search={{
          redirect: `/manga/${slug}`,
          error: undefined,
          message: undefined,
        }}
        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
      >
        <ListPlus className="size-4" /> Add to List
      </Link>
    );
  }

  if (state.isLoading) {
    return (
      <div
        className="h-24 animate-pulse rounded-md bg-surface"
        aria-label="Loading tracking controls"
      />
    );
  }

  if (state.isError) {
    return (
      <p className="border-y border-border py-3 text-sm text-muted-foreground">
        Tracking controls are temporarily unavailable.
      </p>
    );
  }

  const entry = state.data?.libraryEntry;
  if (!entry) {
    return (
      <Button
        type="button"
        className="w-full"
        disabled={save.isPending}
        onClick={() => save.mutate()}
      >
        <ListPlus className="size-4" /> Add to List
      </Button>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <div className="space-y-4 border-y border-border py-4">
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-xs font-medium text-muted-foreground">
          Status
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as TrackingStatus)
            }
            className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-medium text-muted-foreground">
            Chapters
            <Input
              type="number"
              min={0}
              step="0.5"
              value={chapters}
              onChange={(event) => setChapters(Number(event.target.value))}
              className="mt-1"
            />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Volumes
            <Input
              type="number"
              min={0}
              step="0.5"
              value={volumes}
              onChange={(event) => setVolumes(Number(event.target.value))}
              className="mt-1"
            />
          </label>
        </div>
        <Button type="submit" className="w-full" disabled={save.isPending}>
          Save progress
        </Button>
      </form>

      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          Your rating
        </p>
        <div
          className="flex items-center gap-1"
          aria-label="Rate from one to five"
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} star${value === 1 ? "" : "s"}`}
              aria-pressed={state.data?.rating === value}
              onClick={() =>
                rate.mutate(state.data?.rating === value ? null : value)
              }
              className={`grid size-9 place-items-center rounded-md text-sm transition ${
                state.data?.rating === value
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface text-muted-foreground hover:text-foreground"
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="px-0 text-muted-foreground"
        onClick={() => remove.mutate()}
        disabled={remove.isPending}
      >
        <Trash2 className="size-4" /> Remove from list
      </Button>
    </div>
  );
}
