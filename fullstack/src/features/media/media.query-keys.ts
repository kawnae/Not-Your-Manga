export const mediaQueryKeys = {
  all: ["media"] as const,
  covers: (mangaId: string) => ["media", "covers", mangaId] as const,
  pages: (chapterId: string) => ["media", "pages", chapterId] as const,
  overview: ["media", "overview"] as const,
};
