import { Link } from "@tanstack/react-router";

import type { OwnLibraryComment } from "@/features/community/comment.types";
import { formatRelativeReadAt } from "@/features/library/library-profile";

export function LibraryCommentsTab({
  comments,
  total,
}: {
  comments: OwnLibraryComment[];
  total: number;
}) {
  if (comments.length === 0) {
    return (
      <div className="px-6 py-14 text-center">
        <p className="text-sm font-medium text-foreground">No comments yet</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          Comments you post on manga and chapters will show up here.
        </p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 font-meta text-sm text-muted-foreground">
        Showing {comments.length}
        {total > comments.length ? ` of ${total}` : ""} comments
      </p>
      <ul className="space-y-4">
        {comments.map((c) => {
          const title = c.mangaTitle ?? "Untitled";
          const chapterLabel =
            c.chapterNumber != null ? `Ch. ${c.chapterNumber}` : null;
          return (
            <li
              key={c.id}
              className="rounded-md border border-border bg-card p-5"
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                {c.mangaSlug ? (
                  <Link
                    to="/manga/$slug"
                    params={{ slug: c.mangaSlug }}
                    className="text-sm font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
                  >
                    {title}
                  </Link>
                ) : (
                  <span className="text-sm font-semibold text-foreground">
                    {title}
                  </span>
                )}
                {chapterLabel ? (
                  <span className="font-meta text-xs text-muted-foreground">
                    {chapterLabel}
                  </span>
                ) : null}
                <span className="ml-auto font-meta text-xs text-muted-foreground">
                  {formatRelativeReadAt(c.createdAt)}
                </span>
              </div>
              {c.isSpoiler ? (
                <p className="mt-2 font-meta text-[0.6875rem] tracking-[0.12em] text-muted-foreground uppercase">
                  Spoiler
                </p>
              ) : null}
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                {c.body}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
