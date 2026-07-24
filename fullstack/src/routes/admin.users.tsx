import { createFileRoute } from "@tanstack/react-router";

import { AdminUsersPage } from "@/components/admin/AdminUsersPage";

export const Route = createFileRoute("/admin/users")({
  ssr: true,
  component: AdminUsersPage,
  head: () => ({
    meta: [
      { title: "Admin users — NotYourManga" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
});
