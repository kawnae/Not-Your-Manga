export const commentQueryKeys = {
  all: ["community", "comments"] as const,
  lists: () => [...commentQueryKeys.all, "list"] as const,
  list: (filters: { mangaId?: string; chapterId?: string }) =>
    [...commentQueryKeys.lists(), filters] as const,
  access: () => ["community", "access"] as const,
  ownReport: (commentId: string) =>
    [...commentQueryKeys.all, "own-report", commentId] as const,
};

export const moderationQueryKeys = {
  all: ["admin", "moderation"] as const,
  reports: (filters: unknown) =>
    [...moderationQueryKeys.all, "reports", filters] as const,
  comments: (filters: unknown) =>
    [...moderationQueryKeys.all, "comments", filters] as const,
  users: (filters: unknown) =>
    [...moderationQueryKeys.all, "users", filters] as const,
  userDetail: (userId: string) =>
    [...moderationQueryKeys.all, "user", userId] as const,
  audit: (filters: unknown) =>
    [...moderationQueryKeys.all, "audit", filters] as const,
  openReportCount: () =>
    [...moderationQueryKeys.all, "open-report-count"] as const,
};
