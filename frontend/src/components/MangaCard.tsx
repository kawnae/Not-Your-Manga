import { Link } from "@tanstack/react-router";
import type { Manga } from "@/lib/manga-data";

export function MangaCard({
  manga,
  showProgress = false,
}: {
  manga: Manga;
  showProgress?: boolean;
}) {
  return (
    <Link
      to="/manga/$slug"
      params={{ slug: manga.slug }}
      className="group block"
    >
      <div className="overflow-hidden rounded-md border border-border bg-card transition group-hover:border-accent/50">
        <div className="aspect-[3/4] w-full overflow-hidden bg-surface">
          <img
            src={manga.cover}
            alt={manga.title}
            loading="lazy"
            width={768}
            height={1024}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
          />
        </div>
        {showProgress && typeof manga.progress === "number" && (
          <div className="h-1 w-full bg-surface">
            <div
              className="h-full bg-accent"
              style={{ width: `${Math.round(manga.progress * 100)}%` }}
            />
          </div>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="font-display text-sm font-medium leading-snug text-foreground line-clamp-2 group-hover:text-accent">
          {manga.title}
        </h3>
        <p className="font-meta text-xs text-muted-foreground">
          Ch. {manga.latestChapter.number} · {manga.latestChapter.date}
        </p>
      </div>
    </Link>
  );
}
