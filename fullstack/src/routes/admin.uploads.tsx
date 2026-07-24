import { createFileRoute } from "@tanstack/react-router";

import { AdminUploadsPage } from "@/components/admin/AdminUploadsPage";

export const Route = createFileRoute("/admin/uploads")({
  ssr: true,
  component: AdminUploadsPage,
  head: () => ({
    meta: [
      { title: "Admin uploads — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
