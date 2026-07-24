import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { getCurrentUser } from "@/lib/auth.functions";
import { safeInternalPath } from "@/lib/auth/redirect";

export const Route = createFileRoute("/_authenticated")({
  ssr: true,
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser();

    if (!user) {
      const redirectTo = safeInternalPath(
        `${location.pathname}${location.searchStr}`,
        "/library",
      );

      throw redirect({
        to: "/sign-in",
        search: { redirect: redirectTo, error: undefined },
      });
    }

    const onOnboarding = location.pathname.startsWith("/onboarding");
    if (!user.profileComplete && !onOnboarding) {
      throw redirect({ to: "/onboarding/profile" });
    }

    if (user.profileComplete && onOnboarding) {
      throw redirect({ to: "/library", search: { tab: undefined } });
    }

    return { user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return <Outlet />;
}
