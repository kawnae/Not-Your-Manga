import { createFileRoute, Outlet } from "@tanstack/react-router";

import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideAuthenticatedRouteAccess,
  decideOnboardingAccess,
  SIGNED_OUT_ROUTE_ACCESS,
} from "@/lib/auth/route-access";

function redirectSearchParam(searchStr: string): string | undefined {
  const raw = searchStr.startsWith("?") ? searchStr.slice(1) : searchStr;
  if (!raw) return undefined;
  return new URLSearchParams(raw).get("redirect") ?? undefined;
}

export const Route = createFileRoute("/_authenticated")({
  ssr: true,
  beforeLoad: async ({ context, location }) => {
    const routeAccess = context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS;
    const onOnboarding = location.pathname.startsWith("/onboarding");
    const returnPath = `${location.pathname}${location.searchStr}`;

    const decision = onOnboarding
      ? decideOnboardingAccess({
          state: routeAccess.state,
          pendingDestination: redirectSearchParam(location.searchStr),
        })
      : decideAuthenticatedRouteAccess({
          state: routeAccess.state,
          returnPath,
        });

    applyRouteDecision(decision);

    return { user: routeAccess.user, routeAccess };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return <Outlet />;
}
