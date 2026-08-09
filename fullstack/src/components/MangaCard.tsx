import { Link } from "@tanstack/react-router";
import type { CatalogueManga } from "@/features/catalogue/catalogue.types";

export function MangaCard({ manga }: { manga: CatalogueManga }) {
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
              <span className="text-xs text-muted-foreground line-clamp-3">
                {manga.title}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="text-sm font-medium leading-snug text-foreground line-clamp-2 group-hover:text-secondary">
          {manga.title}
        </h3>
        <p className="font-meta text-xs text-muted-foreground">
          {manga.authors?.[0] ?? manga.genres?.[0] ?? "Author unknown"}
        </p>
      </div>
    </Link>
  );
}
