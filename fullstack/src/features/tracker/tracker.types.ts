import type { MangaType, SeriesStatus } from "@/features/manga/schema";

export const TRACKING_STATUSES = [
  "reading",
  "completed",
  "on_hold",
  "plan_to_read",
  "dropped",
] as const;

export type TrackingStatus = (typeof TRACKING_STATUSES)[number];

export type LocalManga = {
  id: string;
  source: string;
  externalId: string | null;
  sourceUrl: string | null;
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  authors: string[];
  artists: string[];
  mangaType: MangaType;
  seriesStatus: SeriesStatus;
  releaseYear: number | null;
  coverUrl: string | null;
  genres: string[];
  totalChapters: number | null;
  totalVolumes: number | null;
  metadataSyncedAt: string | null;
  ratingAverage: number;
  ratingCount: number;
  trackedCount: number;
  commentCount: number;
};

export type LibraryEntry = {
  manga: LocalManga;
  status: TrackingStatus;
  progressChapters: number;
  progressVolumes: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LibraryActivity = {
  chaptersReadLifetime: number;
  ratingsCount: number;
  memberSince: string | null;
};

export type MangaCommunityState = {
  libraryEntry: Omit<LibraryEntry, "manga"> | null;
  rating: number | null;
};
