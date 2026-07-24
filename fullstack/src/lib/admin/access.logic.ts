import type { AuthUser } from "@/lib/auth/types";

export type AdminPortalAccess =
  | { status: "signed_out" }
  | { status: "forbidden"; user: AuthUser }
  | { status: "admin"; user: AuthUser };

export type AdminRedirectDecision =
  | { action: "allow"; access: AdminPortalAccess }
  | {
      action: "redirect";
      to: "/admin" | "/admin/sign-in";
      search?: { denied?: string; error?: undefined };
    };

/**
 * Pure redirect policy for admin routes — prevents loops.
 */
export function decideAdminRouteAccess(input: {
  pathname: string;
  access: AdminPortalAccess;
  deniedFlag?: string | undefined;
}): AdminRedirectDecision {
  const isSignIn = input.pathname === "/admin/sign-in";

  if (isSignIn) {
    if (input.access.status === "admin") {
      return { action: "redirect", to: "/admin" };
    }
    return { action: "allow", access: input.access };
  }

  if (input.access.status === "signed_out") {
    return {
      action: "redirect",
      to: "/admin/sign-in",
      search: { denied: undefined, error: undefined },
    };
  }

  if (input.access.status === "forbidden") {
    return {
      action: "redirect",
      to: "/admin/sign-in",
      search: { denied: "1", error: undefined },
    };
  }

  return { action: "allow", access: input.access };
}
