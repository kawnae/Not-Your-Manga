import { AdminShell } from "@/components/admin/AdminShell";
import { PublicPageShell } from "@/components/PublicPageShell";
import { OrbitalLoader } from "@/components/ui/orbital-loader";
import type { AuthUser } from "@/lib/auth";

function PendingMain() {
  return (
    <main
      id="main-content"
      className="flex flex-1 items-center justify-center py-24"
    >
      <OrbitalLoader />
    </main>
  );
}

export function isAdminPortalPath(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    (pathname.startsWith("/admin/") && pathname !== "/admin/sign-in")
  );
}

/** Loading state that keeps site chrome visible during route transitions. */
export function RoutePendingScreen({
  user,
  showAdminShell,
}: {
  user: AuthUser | null;
  showAdminShell: boolean;
}) {
  if (showAdminShell && user) {
    return (
      <AdminShell user={user}>
        <PendingMain />
      </AdminShell>
    );
  }

  return (
    <PublicPageShell>
      <PendingMain />
    </PublicPageShell>
  );
}
