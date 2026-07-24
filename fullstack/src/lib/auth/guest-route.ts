import { redirect } from "@tanstack/react-router";

import {
  decideGuestRouteAccess,
  type RouteAccessState,
  type RouteDecision,
} from "@/lib/auth/route-access";

function hrefFromDecision(
  decision: Extract<RouteDecision, { action: "redirect" }>,
): string {
  if (decision.href) return decision.href;

  const to = decision.to ?? "/sign-in";
  if (!decision.search) return to;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(decision.search)) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${to}?${query}` : to;
}

/**
 * Apply a pure route decision by throwing a TanStack redirect when needed.
 */
export function applyRouteDecision(decision: RouteDecision): void {
  if (decision.action === "allow" || decision.action === "denied") {
    return;
  }

  throw redirect({ href: hrefFromDecision(decision) });
}

/**
 * Guest-only routes (sign-in / sign-up): send authenticated users away
 * before the page renders.
 */
export function assertGuestRouteAccess(state: RouteAccessState): void {
  applyRouteDecision(decideGuestRouteAccess(state));
}
