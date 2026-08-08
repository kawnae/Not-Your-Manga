import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/settings/security")({
  validateSearch: (search: Record<string, unknown>) => ({
    enroll: typeof search.enroll === "string" ? search.enroll : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/settings",
      search: { tab: "security", enroll: search.enroll },
      replace: true,
    });
  },
  component: () => null,
});
