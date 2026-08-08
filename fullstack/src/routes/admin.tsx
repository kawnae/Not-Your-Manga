import {
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/AdminShell";
import {
  getAdminPortalBootstrap,
  type AdminPortalAccess,
} from "@/lib/admin/access.functions";
import {
  readAdminBootstrapCache,
  writeAdminBootstrapCache,
} from "@/lib/admin/admin-bootstrap-cache";
import { applyRouteDecision } from "@/lib/auth/guest-route";
import {
  decideAdminEntryAccess,
  decideAdminRouteAccess,
  SIGNED_OUT_ROUTE_ACCESS,
  toAdminPortalAccess,
} from "@/lib/auth/route-access";

export const Route = createFileRoute("/admin")({
  ssr: true,
  // Reuse bootstrap authorization between sidebar tabs for one minute.
  staleTime: 60_000,
  beforeLoad: async ({ context, location }) => {
    const routeAccess = context.routeAccess ?? SIGNED_OUT_ROUTE_ACCESS;
    const isSignIn = location.pathname === "/admin/sign-in";

    const decision = isSignIn
      ? decideAdminEntryAccess({ state: routeAccess.state })
      : decideAdminRouteAccess({
          state: routeAccess.state,
          pathname: location.pathname,
          searchStr: location.searchStr,
        });

    // denied → stay on /admin/sign-in and render the safe denied UI
    applyRouteDecision(decision);

    const adminAccess = toAdminPortalAccess(routeAccess);

    if (!isSignIn && routeAccess.state === "complete_admin") {
      // Independent server-function authorization (route guard alone is not enough).
      const bootstrap =
        readAdminBootstrapCache() ?? (await getAdminPortalBootstrap());
      if (bootstrap.ok) {
        writeAdminBootstrapCache(bootstrap);
      }
      if (!bootstrap.ok) {
        if (bootstrap.code === "MFA_ENROLLMENT_REQUIRED") {
          applyRouteDecision({
            action: "redirect",
            to: "/settings",
            search: { tab: "security", enroll: "1" },
          });
        } else if (bootstrap.code === "AAL_REQUIRED") {
          applyRouteDecision({
            action: "redirect",
            to: "/auth/mfa",
            search: {
              next: "/admin",
              mode: "challenge",
            },
          });
        } else {
          applyRouteDecision({
            action: "redirect",
            to: "/admin/sign-in",
            search: {
              denied: "1",
              error: undefined,
              redirect: undefined,
              message: undefined,
            },
          });
        }
      }
      return { adminAccess, adminBootstrap: bootstrap, routeAccess };
    }

    return { adminAccess, adminBootstrap: null, routeAccess };
  },
  component: AdminLayout,
});

function AdminLayout() {
  const { adminAccess } = Route.useRouteContext();
  return <AdminRouteFrame access={adminAccess} />;
}

function AdminRouteFrame({ access }: { access: AdminPortalAccess }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isSignIn = pathname === "/admin/sign-in";

  if (isSignIn || access.status !== "admin") {
    return <Outlet />;
  }

  return (
    <AdminShell user={access.user}>
      <Outlet />
    </AdminShell>
  );
}
