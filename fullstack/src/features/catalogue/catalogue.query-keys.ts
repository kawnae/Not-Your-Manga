export const catalogueQueryKeys = {
  all: ["catalogue"] as const,
  browse: (input: unknown) => ["catalogue", "browse", input] as const,
  search: (input: unknown) => ["catalogue", "search", input] as const,
  detail: (slug: string) => ["catalogue", "detail", slug] as const,
  community: (userId: string, mangaId: string) =>
    ["catalogue", "community", userId, mangaId] as const,
};
