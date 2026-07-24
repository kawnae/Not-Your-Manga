import { createFileRoute } from "@tanstack/react-router";

import { AdminCommentsPage } from "@/components/admin/AdminCommentsPage";

export const Route = createFileRoute("/admin/comments")({
  ssr: true,
  component: AdminCommentsPage,
  head: () => ({
    meta: [
      { title: "Admin comments — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
