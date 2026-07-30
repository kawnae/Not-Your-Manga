import { Link } from "@tanstack/react-router";
import type { PublicMangaCard } from "@/features/catalogue/public-catalogue.types";

export function MangaCard({
  manga,
  progress = null,
}: {
  manga: PublicMangaCard;
  /** 0–1 continue-reading progress. Omit when unknown. */
  progress?: number | null;
}) {
  return (
    <Link
      to="/manga/$slug"
      params={{ slug: manga.slug }}
      className="group block"
    >
      <div className="overflow-hidden rounded-md border border-border bg-card transition group-hover:border-accent/50">
        <div className="aspect-[3/4] w-full overflow-hidden bg-surface">
          {manga.coverUrl ? (
            <img
              src={manga.coverUrl}
              alt={manga.title}
              loading="lazy"
              width={768}
              height={1024}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center bg-gradient-to-br from-surface to-border px-3 text-center">
              <span className="font-display text-xs text-muted-foreground line-clamp-3">
                {manga.title}
              </span>
            </div>
          )}
        </div>
        {progress !== null && (
          <div className="h-1 w-full bg-surface">
            <div
              className="h-full bg-primary"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="font-display text-sm font-medium leading-snug text-foreground line-clamp-2 group-hover:text-secondary">
          {manga.title}
        </h3>
        <p className="font-meta text-xs text-muted-foreground">
          {manga.latestChapter
            ? `Ch. ${manga.latestChapter.chapterNumber}${
                manga.latestChapter.title
                  ? ` · ${manga.latestChapter.title}`
                  : ""
              }`
            : "No chapters yet"}
        </p>
      </div>
    </Link>
  );
}
