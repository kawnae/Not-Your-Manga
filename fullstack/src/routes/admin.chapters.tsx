import { createFileRoute } from "@tanstack/react-router";

import { AdminChaptersPage } from "@/components/admin/AdminChaptersPage";

export const Route = createFileRoute("/admin/chapters")({
  ssr: true,
  component: AdminChaptersPage,
  head: () => ({
    meta: [
      { title: "Admin chapters — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
