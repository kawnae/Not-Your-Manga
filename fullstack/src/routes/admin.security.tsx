import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { SecuritySettingsPanel } from "@/components/security/SecuritySettingsPanel";
import { getSecuritySettings } from "@/lib/auth/mfa.functions";

export const Route = createFileRoute("/admin/security")({
  ssr: true,
  staleTime: 30_000,
  validateSearch: (search: Record<string, unknown>) => ({
    enroll: typeof search.enroll === "string" ? search.enroll : undefined,
  }),
  loader: async () => {
    const result = await getSecuritySettings();
    return result;
  },
  head: () => ({
    meta: [
      { title: "Admin security — NotYourManga" },
      {
        name: "description",
        content:
          "Manage multi-factor authentication and signed-in devices for your admin account.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminSecurityPage,
});

function AdminSecurityPage() {
  const loaderData = Route.useLoaderData();
  const { enroll } = Route.useSearch();
  const navigate = useNavigate();

  return (
    <SecuritySettingsPanel
      initialResult={loaderData}
      enroll={enroll}
      onClearEnroll={() =>
        navigate({
          to: "/admin/security",
          search: { enroll: undefined },
          replace: true,
        })
      }
    />
  );
}
