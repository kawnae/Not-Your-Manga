import { createCatalogueProvider } from "@/features/catalogue-provider/provider.factory.server";
import { parseProviderMangaSlug } from "@/features/catalogue-provider/provider-slug";
import {
  CatalogueProviderError,
  type CataloguePage,
  type CatalogueQuery,
  type NormalizedManga,
} from "@/features/catalogue-provider/provider.types";
import { createClient } from "@/lib/supabase/server.server";
import { safeLog } from "@/lib/security/logger.server";
import type { Database } from "@/types/database.generated";
import {
  getLocalMangaBySlug,
  listLegacyManga,
  mapLocalManga,
  materializeManga,
} from "@/features/tracker/tracker.repository.server";
import type { LocalManga } from "@/features/tracker/tracker.types";

import type { CatalogueListResult, CatalogueManga } from "./catalogue.types";

type MangaRow = Database["public"]["Tables"]["manga"]["Row"];
type StatsRow = Database["public"]["Tables"]["manga_statistics"]["Row"];
type MangaWithStats = MangaRow & {
  manga_statistics: StatsRow | StatsRow[] | null;
};

function fromLocal(manga: LocalManga, stale = false): CatalogueManga {
  return {
    localId: manga.id,
    source: manga.source,
    externalId: manga.externalId,
    sourceUrl: manga.sourceUrl,
    slug: manga.slug,
    title: manga.title,
    alternativeTitles: manga.alternativeTitles,
    synopsis: manga.synopsis,
    authors: manga.authors,
    artists: manga.artists,
    mangaType: manga.mangaType,
    seriesStatus: manga.seriesStatus,
    releaseYear: manga.releaseYear,
    coverUrl: manga.coverUrl,
    genres: manga.genres,
    totalChapters: manga.totalChapters,
    totalVolumes: manga.totalVolumes,
    metadataUpdatedAt: manga.metadataSyncedAt,
    ratingAverage: manga.ratingAverage,
    ratingCount: manga.ratingCount,
    trackedCount: manga.trackedCount,
    commentCount: manga.commentCount,
    stale,
  };
}

function fromProvider(
  manga: NormalizedManga,
  local?: LocalManga,
): CatalogueManga {
  return {
    localId: local?.id ?? null,
    source: manga.source,
    externalId: manga.externalId,
    sourceUrl: manga.sourceUrl,
    slug: manga.slug,
    title: manga.title,
    alternativeTitles: manga.alternativeTitles,
    synopsis: manga.synopsis,
    authors: manga.authors,
    artists: manga.artists,
    mangaType: manga.mangaType,
    seriesStatus: manga.seriesStatus,
    releaseYear: manga.releaseYear,
    coverUrl: manga.coverUrl,
    genres: manga.genres,
    totalChapters: manga.totalChapters,
    totalVolumes: manga.totalVolumes,
    metadataUpdatedAt: manga.metadataUpdatedAt,
    ratingAverage: local?.ratingAverage ?? 0,
    ratingCount: local?.ratingCount ?? 0,
    trackedCount: local?.trackedCount ?? 0,
    commentCount: local?.commentCount ?? 0,
    stale: false,
  };
}

async function overlayPage(page: CataloguePage): Promise<CatalogueListResult> {
  const bySource = new Map<string, string[]>();
  for (const item of page.items) {
    const ids = bySource.get(item.source) ?? [];
    ids.push(item.externalId);
    bySource.set(item.source, ids);
  }

  const localByIdentity = new Map<string, LocalManga>();
  const supabase = createClient();
  try {
    await Promise.all(
      [...bySource].map(async ([source, ids]) => {
        const { data, error } = await supabase
          .from("manga")
          .select("*, manga_statistics (*)")
          .eq("source", source)
          .in("external_id", ids);
        if (error) throw new Error("Unable to load local catalogue overlays.");
        for (const row of (data ?? []) as MangaWithStats[]) {
          const local = mapLocalManga(row);
          if (local.externalId)
            localByIdentity.set(`${source}:${local.externalId}`, local);
        }
      }),
    );
  } catch {
    // Provider catalogue reads must remain available while the additive
    // tracker migration is being rolled out or if statistics are unavailable.
    // Tracking mutations still fail closed until the required schema exists.
    safeLog("warn", {
      event: "catalogue_overlay_unavailable",
      stage: "provider_read",
    });
  }

  return {
    items: page.items.map((item) =>
      fromProvider(
        item,
        localByIdentity.get(`${item.source}:${item.externalId}`),
      ),
    ),
    page: page.page,
    pageSize: page.pageSize,
    total: page.total,
    hasNextPage: page.hasNextPage,
    source: page.items[0]?.source ?? "provider",
    providerConfigured: true,
  };
}

async function legacyFallback(
  input: CatalogueQuery,
): Promise<CatalogueListResult> {
  const result = await listLegacyManga(input.page, input.pageSize);
  const needle = input.query?.toLocaleLowerCase();
  const items = result.items.filter((manga) => {
    if (
      needle &&
      ![manga.title, ...manga.alternativeTitles, ...manga.authors]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle)
    )
      return false;
    if (input.mangaTypes?.length && !input.mangaTypes.includes(manga.mangaType))
      return false;
    if (input.seriesStatus && manga.seriesStatus !== input.seriesStatus)
      return false;
    if (
      input.genres?.length &&
      !input.genres.every((genre) =>
        manga.genres.some(
          (candidate) => candidate.toLowerCase() === genre.toLowerCase(),
        ),
      )
    )
      return false;
    return true;
  });
  return {
    items: items.map((item) => fromLocal(item, true)),
    page: input.page,
    pageSize: input.pageSize,
    total: needle ? items.length : result.total,
    hasNextPage: input.page * input.pageSize < result.total,
    source: "legacy",
    providerConfigured: false,
  };
}

async function providerOrLegacy(
  operation: () => Promise<CataloguePage>,
  input: CatalogueQuery,
): Promise<CatalogueListResult> {
  try {
    return await overlayPage(await operation());
  } catch (error) {
    if (
      error instanceof CatalogueProviderError &&
      error.code === "PROVIDER_NOT_CONFIGURED"
    ) {
      return legacyFallback(input);
    }
    throw error;
  }
}

export async function browse(
  input: CatalogueQuery,
): Promise<CatalogueListResult> {
  const provider = createCatalogueProvider();
  return providerOrLegacy(() => provider.browse(input), input);
}

export async function search(
  input: CatalogueQuery,
): Promise<CatalogueListResult> {
  const provider = createCatalogueProvider();
  return providerOrLegacy(() => provider.search(input), input);
}

export async function discover(
  kind: "trending" | "popular" | "current",
  input: CatalogueQuery,
): Promise<CatalogueListResult> {
  const provider = createCatalogueProvider();
  return providerOrLegacy(() => provider.discover(kind, input), input);
}

export async function detail(slug: string): Promise<CatalogueManga | null> {
  let local: LocalManga | null = null;
  try {
    local = await getLocalMangaBySlug(slug);
  } catch {
    safeLog("warn", {
      event: "catalogue_local_detail_unavailable",
      stage: "provider_read",
    });
  }
  const provider = createCatalogueProvider();

  if (local?.source === "legacy" || provider.source === "unconfigured") {
    return local ? fromLocal(local, local.source !== "legacy") : null;
  }

  const identity = parseProviderMangaSlug(slug, [provider.source]);
  if (!identity) return local ? fromLocal(local, true) : null;
  try {
    const remote = await provider.getByExternalId(identity.externalId);
    if (!remote || remote.slug !== slug)
      return local ? fromLocal(local, true) : null;
    try {
      return fromLocal(await materializeManga(remote));
    } catch {
      safeLog("warn", {
        event: "catalogue_materialization_unavailable",
        stage: "provider_read",
      });
      return fromProvider(remote, local ?? undefined);
    }
  } catch (error) {
    if (local && error instanceof CatalogueProviderError)
      return fromLocal(local, true);
    throw error;
  }
}

export async function related(
  slug: string,
  limit: number,
): Promise<CatalogueManga[]> {
  const current = await detail(slug);
  if (!current?.externalId) return [];
  const provider = createCatalogueProvider();
  if (provider.source !== current.source) return [];
  try {
    const items = await provider.related(current.externalId, limit);
    return (
      await overlayPage({
        items,
        page: 1,
        pageSize: limit,
        total: items.length,
        hasNextPage: false,
      })
    ).items;
  } catch (error) {
    if (error instanceof CatalogueProviderError) return [];
    throw error;
  }
}

export async function randomSlug(): Promise<string | null> {
  const provider = createCatalogueProvider();
  try {
    return (await provider.random())?.slug ?? null;
  } catch (error) {
    if (
      error instanceof CatalogueProviderError &&
      error.code === "PROVIDER_NOT_CONFIGURED"
    ) {
      return (await listLegacyManga(1, 1)).items[0]?.slug ?? null;
    }
    throw error;
  }
}
