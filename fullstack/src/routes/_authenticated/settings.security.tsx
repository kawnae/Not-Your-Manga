import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { SiteHeader } from "@/components/SiteHeader";
import { SecuritySettingsPanel } from "@/components/security/SecuritySettingsPanel";
import { getSecuritySettings } from "@/lib/auth/mfa.functions";

export const Route = createFileRoute("/_authenticated/settings/security")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    enroll: typeof search.enroll === "string" ? search.enroll : undefined,
  }),
  loader: async () => {
    const result = await getSecuritySettings();
    return result;
  },
  head: () => ({
    meta: [
      { title: "Security settings — NotYourManga" },
      {
        name: "description",
        content:
          "Manage password, multi-factor authentication, and signed-in devices.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SecuritySettingsPage,
});

function SecuritySettingsPage() {
  const loaderData = Route.useLoaderData();
  const { enroll } = Route.useSearch();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
      >
        <SecuritySettingsPanel
          initialResult={loaderData}
          enroll={enroll}
          onClearEnroll={() =>
            navigate({
              to: "/settings/security",
              search: { enroll: undefined },
              replace: true,
            })
          }
        />
      </main>
    </div>
  );
}
