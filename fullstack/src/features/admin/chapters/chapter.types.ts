import type { PublicationStatus } from "../../manga/schema.ts";

export type AdminChapterListItem = {
  id: string;
  mangaId: string;
  mangaTitle: string;
  mangaPublicationStatus: PublicationStatus;
  chapterNumber: number;
  title: string | null;
  volumeNumber: number | null;
  publicationStatus: PublicationStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  pageCount: number;
};

export type AdminChapterDetail = AdminChapterListItem;

export type AdminChapterListResult = {
  items: AdminChapterListItem[];
  total: number;
  page: number;
  pageSize: number;
};
