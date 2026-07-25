import { createFileRoute } from "@tanstack/react-router";

import { AdminChaptersPage } from "@/components/admin/AdminChaptersPage";

type AdminChaptersSearch = {
  mangaId?: string;
};

export const Route = createFileRoute("/admin/chapters")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>): AdminChaptersSearch => ({
    mangaId: typeof search.mangaId === "string" ? search.mangaId : undefined,
  }),
  component: AdminChaptersPage,
  head: () => ({
    meta: [
      { title: "Admin chapters — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
