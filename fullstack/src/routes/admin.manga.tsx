import { createFileRoute } from "@tanstack/react-router";

import { AdminMangaPage } from "@/components/admin/AdminMangaPage";

export const Route = createFileRoute("/admin/manga")({
  ssr: true,
  component: AdminMangaPage,
  head: () => ({
    meta: [
      { title: "Admin manga — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
