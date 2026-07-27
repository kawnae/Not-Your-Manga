import { createFileRoute } from "@tanstack/react-router";

import { exchangeAuthCode } from "@/lib/auth.functions";
import { getPostAuthMfaDecision } from "@/lib/auth/mfa.functions";
import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideAuthCallbackDestination,
  safeReturnPath,
} from "@/lib/auth/route-access";
import { NOINDEX_ROBOTS } from "@/lib/seo/public-url";

export const Route = createFileRoute("/auth/callback")({
  ssr: true,
  head: () => ({
    meta: [{ name: "robots", content: NOINDEX_ROBOTS }],
  }),
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === "string" ? search.code : undefined,
    next: typeof search.next === "string" ? search.next : undefined,
    purpose: typeof search.purpose === "string" ? search.purpose : undefined,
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
          message: undefined,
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
          message: undefined,
        },
      });
      return;
    }

    if (search.purpose === "recovery") {
      applyRouteDecision({
        action: "redirect",
        to: "/auth/update-password",
      });
      return;
    }

    let mfa: "continue" | "challenge" | "enroll" = "continue";
    try {
      const mfaDecision = await getPostAuthMfaDecision();
      if (mfaDecision.ok) {
        mfa = mfaDecision.decision;
      }
    } catch {
      mfa = "continue";
    }

    applyRouteDecision(
      decideAuthCallbackDestination({
        profileComplete: result.user.profileComplete,
        nextCandidate: next,
        mfa,
      }),
    );
  },
});
