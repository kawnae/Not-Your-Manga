import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bookmark, BookmarkPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  getMangaBookmarkStatus,
  toggleLibraryBookmark,
} from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import { useAuth } from "@/lib/auth";

type MangaBookmarkButtonProps = {
  mangaId: string;
  mangaSlug: string;
  variant?: "detail" | "reader";
};

export function MangaBookmarkButton({
  mangaId,
  mangaSlug,
  variant = "detail",
}: MangaBookmarkButtonProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const returnPath = `/manga/${mangaSlug}`;

  const statusQuery = useQuery({
    queryKey: [...publicCatalogueQueryKeys.mangaDetail(mangaSlug), "bookmark"],
    enabled: Boolean(user),
    queryFn: async () => {
      const result = await getMangaBookmarkStatus({ data: { mangaId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data.bookmarked;
    },
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const result = await toggleLibraryBookmark({ data: { mangaId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data.bookmarked;
    },
    onSuccess: async (bookmarked) => {
      await queryClient.invalidateQueries({
        queryKey: publicCatalogueQueryKeys.library(user?.id ?? ""),
      });
      await queryClient.invalidateQueries({
        queryKey: publicCatalogueQueryKeys.mangaDetail(mangaSlug),
      });
      toast.success(
        bookmarked ? "Added to your library." : "Removed from your library.",
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not update your library.");
    },
  });

  if (!user) {
    if (variant === "reader") {
      return (
        <Link
          to="/sign-in"
          search={{
            redirect: returnPath,
            error: undefined,
            message: undefined,
          }}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:text-foreground"
          aria-label="Sign in to bookmark"
        >
          <Bookmark className="h-4 w-4" strokeWidth={1.5} />
        </Link>
      );
    }

    return (
      <Link
        to="/sign-in"
        search={{
          redirect: returnPath,
          error: undefined,
          message: undefined,
        }}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface"
      >
        <BookmarkPlus className="h-4 w-4" strokeWidth={1.75} />
        Add to library
      </Link>
    );
  }

  const bookmarked = statusQuery.data ?? false;
  const pending = statusQuery.isPending || mutation.isPending;
  const label = bookmarked ? "Remove from library" : "Add to library";

  if (variant === "reader") {
    return (
      <button
        type="button"
        onClick={() => mutation.mutate()}
        disabled={pending}
        aria-label={label}
        aria-pressed={bookmarked}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:text-foreground disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
        ) : (
          <Bookmark
            className={
              "h-4 w-4 " + (bookmarked ? "fill-current text-secondary" : "")
            }
            strokeWidth={1.5}
          />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={pending}
      aria-pressed={bookmarked}
      className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
      ) : bookmarked ? (
        <Bookmark
          className="h-4 w-4 fill-current text-secondary"
          strokeWidth={1.75}
        />
      ) : (
        <BookmarkPlus className="h-4 w-4" strokeWidth={1.75} />
      )}
      {bookmarked ? "In your library" : "Add to library"}
    </button>
  );
}
