import { createFileRoute } from "@tanstack/react-router";

import { AdminOverviewPage } from "@/components/admin/AdminOverviewPage";

export const Route = createFileRoute("/admin/")({
  ssr: true,
  component: AdminOverviewPage,
  head: () => ({
    meta: [
      { title: "Admin overview — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
