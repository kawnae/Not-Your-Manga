import { createFileRoute, redirect } from "@tanstack/react-router";

import { exchangeAuthCode } from "@/lib/auth.functions";
import { safeInternalPath } from "@/lib/auth/redirect";

export const Route = createFileRoute("/auth/callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === "string" ? search.code : undefined,
    next: typeof search.next === "string" ? search.next : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
    error_description:
      typeof search.error_description === "string"
        ? search.error_description
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const next = safeInternalPath(search.next, "/library");

    if (search.error || !search.code) {
      throw redirect({
        to: "/sign-in",
        search: {
          redirect: next === "/library" ? undefined : next,
          error: "auth",
        },
      });
    }

    const result = await exchangeAuthCode({ data: { code: search.code } });

    if (!result.ok) {
      throw redirect({
        to: "/sign-in",
        search: {
          redirect: next === "/library" ? undefined : next,
          error: "auth",
        },
      });
    }

    if (!result.user.profileComplete) {
      throw redirect({ to: "/onboarding/profile" });
    }

    throw redirect({ href: next });
  },
});
