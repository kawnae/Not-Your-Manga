/**
 * Map PostgREST / Postgres failures to safe CatalogueError values.
 * Never forward SQLSTATE, constraint names, or raw messages to clients.
 */

import {
  MANGA_TYPES,
  PUBLICATION_STATUSES,
  SERIES_STATUSES,
  type MangaType,
  type PublicationStatus,
  type SeriesStatus,
} from "../../manga/schema.ts";

import {
  catalogueForbidden,
  catalogueNotFound,
  catalogueUnexpected,
  confirmationMismatchError,
  duplicateChapterError,
  duplicateSlugError,
  genreInUseError,
  invalidGenreError,
  mangaMediaBlocksDeletionError,
  chapterMediaBlocksDeletionError,
  type CatalogueError,
} from "./catalogue.errors.ts";

export function asMangaType(value: string): MangaType {
  if ((MANGA_TYPES as readonly string[]).includes(value)) {
    return value as MangaType;
  }
  throw catalogueUnexpected();
}

export function asSeriesStatus(value: string): SeriesStatus {
  if ((SERIES_STATUSES as readonly string[]).includes(value)) {
    return value as SeriesStatus;
  }
  throw catalogueUnexpected();
}

export function asPublicationStatus(value: string): PublicationStatus {
  if ((PUBLICATION_STATUSES as readonly string[]).includes(value)) {
    return value as PublicationStatus;
  }
  throw catalogueUnexpected();
}

type PgLikeError = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
};

export function mapCatalogueDbError(
  error: unknown,
  context: "manga" | "chapter" | "genre" | "generic" = "generic",
): CatalogueError {
  const pg = (error ?? {}) as PgLikeError;
  const code = pg.code ?? "";
  const message = (pg.message ?? "").toLowerCase();
  const details = (pg.details ?? "").toLowerCase();
  const combined = `${message} ${details}`;

  if (code === "42501" || combined.includes("forbidden")) {
    return catalogueForbidden();
  }

  if (
    code === "P0002" ||
    combined.includes("not_found") ||
    combined.includes("0 rows")
  ) {
    return catalogueNotFound();
  }

  if (combined.includes("invalid_genre") || code === "22023") {
    if (combined.includes("confirmation_mismatch")) {
      return confirmationMismatchError();
    }
    if (combined.includes("invalid_genre")) {
      return invalidGenreError();
    }
  }

  if (combined.includes("confirmation_mismatch")) {
    return confirmationMismatchError();
  }

  if (combined.includes("media_blocks_deletion")) {
    return context === "chapter"
      ? chapterMediaBlocksDeletionError()
      : mangaMediaBlocksDeletionError();
  }

  if (code === "23505") {
    if (combined.includes("manga_slug") || combined.includes("slug")) {
      return duplicateSlugError();
    }
    if (
      combined.includes("chapters_manga_number") ||
      combined.includes("chapter_number")
    ) {
      return duplicateChapterError();
    }
    if (combined.includes("genres_slug") || combined.includes("genres_name")) {
      return genreInUseError();
    }
  }

  if (code === "23503") {
    if (context === "genre" || combined.includes("manga_genres")) {
      return genreInUseError();
    }
    if (combined.includes("genre")) {
      return invalidGenreError();
    }
  }

  return catalogueUnexpected();
}

/** Extract RPC/exception text markers from Supabase errors. */
export function mapRpcException(
  error: unknown,
  context: "manga" | "chapter" | "genre" | "generic" = "generic",
): CatalogueError {
  const pg = (error ?? {}) as PgLikeError;
  const message = pg.message ?? "";

  if (message.includes("forbidden")) return catalogueForbidden();
  if (message.includes("not_found")) return catalogueNotFound();
  if (message.includes("invalid_genre")) return invalidGenreError();
  if (message.includes("confirmation_mismatch")) {
    return confirmationMismatchError();
  }
  if (message.includes("media_blocks_deletion")) {
    return context === "chapter"
      ? chapterMediaBlocksDeletionError()
      : mangaMediaBlocksDeletionError();
  }

  return mapCatalogueDbError(error, context);
}
