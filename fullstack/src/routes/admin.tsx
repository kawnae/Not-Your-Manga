import {
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/AdminShell";
import {
  getAdminPreviewAccess,
  type AdminPreviewAccess,
} from "@/lib/admin/preview.functions";

export const Route = createFileRoute("/admin")({
  ssr: true,
  beforeLoad: async ({ location }) => {
    const access = await getAdminPreviewAccess();
    const isSignIn = location.pathname === "/admin/sign-in";

    if (!access.previewEnabled) {
      if (!isSignIn) {
        throw redirect({
          to: "/admin/sign-in",
          search: { error: undefined },
        });
      }
      return { adminPreview: access };
    }

    if (!isSignIn && !access.user) {
      throw redirect({
        to: "/admin/sign-in",
        search: { error: undefined },
      });
    }

    if (isSignIn && access.user) {
      throw redirect({ to: "/admin" });
    }

    return { adminPreview: access };
  },
  component: AdminLayout,
});

function AdminLayout() {
  const { adminPreview } = Route.useRouteContext();
  return <AdminRouteFrame access={adminPreview} />;
}

function AdminRouteFrame({ access }: { access: AdminPreviewAccess }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isSignIn = pathname === "/admin/sign-in";

  if (isSignIn || !access.user) {
    return <Outlet />;
  }

  return (
    <AdminShell user={access.user}>
      <Outlet />
    </AdminShell>
  );
}
