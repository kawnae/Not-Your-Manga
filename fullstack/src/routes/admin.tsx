import {
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/AdminShell";
import {
  getAdminPortalAccess,
  getAdminPortalBootstrap,
  type AdminPortalAccess,
} from "@/lib/admin/access.functions";
import { decideAdminRouteAccess } from "@/lib/admin/access.logic";

export const Route = createFileRoute("/admin")({
  ssr: true,
  beforeLoad: async ({ location }) => {
    const access = await getAdminPortalAccess();
    const decision = decideAdminRouteAccess({
      pathname: location.pathname,
      access,
    });

    if (decision.action === "redirect") {
      throw redirect({
        to: decision.to,
        search:
          decision.to === "/admin/sign-in"
            ? (decision.search ?? { denied: undefined, error: undefined })
            : undefined,
      });
    }

    const isSignIn = location.pathname === "/admin/sign-in";
    if (!isSignIn && access.status === "admin") {
      // Independent server-function authorization (route guard alone is not enough).
      const bootstrap = await getAdminPortalBootstrap();
      if (!bootstrap.ok) {
        throw redirect({
          to: "/admin/sign-in",
          search: { denied: "1", error: undefined },
        });
      }
      return { adminAccess: access, adminBootstrap: bootstrap };
    }

    return { adminAccess: access, adminBootstrap: null };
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
