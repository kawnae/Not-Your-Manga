import { createFileRoute } from "@tanstack/react-router";

import { exchangeAuthCode } from "@/lib/auth.functions";
import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideAuthCallbackDestination,
  safeReturnPath,
} from "@/lib/auth/route-access";

export const Route = createFileRoute("/auth/callback")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === "string" ? search.code : undefined,
    next: typeof search.next === "string" ? search.next : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
    // Accepted for provider cancellation detection only — never returned to users.
    error_description:
      typeof search.error_description === "string"
        ? search.error_description
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const next = safeReturnPath(search.next, "/library");

    // Provider cancel / missing / malformed code — fail closed, no raw errors.
    if (search.error || !search.code?.trim()) {
      applyRouteDecision({
        action: "redirect",
        to: "/sign-in",
        search: {
          redirect: next === "/library" ? undefined : next,
          error: "auth",
        },
      });
      return;
    }

    const result = await exchangeAuthCode({
      data: { code: search.code.trim() },
    });

    if (!result.ok) {
      applyRouteDecision({
        action: "redirect",
        to: "/sign-in",
        search: {
          redirect: next === "/library" ? undefined : next,
          error: "auth",
        },
      });
      return;
    }

    applyRouteDecision(
      decideAuthCallbackDestination({
        profileComplete: result.user.profileComplete,
        nextCandidate: next,
      }),
    );
  },
});
