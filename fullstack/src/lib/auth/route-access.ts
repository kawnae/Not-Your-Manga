import type { AuthUser } from "./types.ts";
import { safeInternalPath } from "./redirect.ts";

/**
 * Access category for every leaf application route.
 * Layout-only routes (__root, _authenticated, /admin layout) are not listed.
 */
export type RouteAccessCategory =
  | "public"
  | "guest-only"
  | "authentication-callback"
  | "profile-onboarding-only"
  | "authenticated-user"
  | "recovery-session"
  | "mfa-transition"
  | "admin-entry"
  | "admin-only";

/**
 * Server-derived user states for route decisions.
 * Invalid / expired sessions must resolve to signed_out after safe cookie handling.
 */
export type RouteAccessState =
  "signed_out" | "incomplete_profile" | "complete_user" | "complete_admin";

export type RouteAccessSnapshot = {
  state: RouteAccessState;
  authenticated: boolean;
  profileComplete: boolean;
  /** Trusted user_roles admin flag (independent of profile completeness). */
  admin: boolean;
  user: AuthUser | null;
};

export type RouteDecision =
  | { action: "allow" }
  | { action: "denied" }
  | {
      action: "redirect";
      to?: string;
      href?: string;
      search?: Record<string, string | undefined>;
    };

export type RouteInventoryEntry = {
  /** Path pattern as in FileRoutesByFullPath (or normalized app path). */
  path: string;
  category: RouteAccessCategory;
  file: string;
};

/**
 * Authoritative inventory of leaf routes. Keep in sync with `src/routeTree.gen.ts`.
 * Every new leaf route must be added here with an access category.
 */
export const ROUTE_ACCESS_INVENTORY: readonly RouteInventoryEntry[] = [
  { path: "/", category: "public", file: "index.tsx" },
  { path: "/browse", category: "public", file: "browse.tsx" },
  { path: "/search", category: "public", file: "search.tsx" },
  {
    path: "/discover/random",
    category: "public",
    file: "discover.random.tsx",
  },
  {
    path: "/discover/this-week",
    category: "public",
    file: "discover.this-week.tsx",
  },
  { path: "/healthz", category: "public", file: "healthz.ts" },
  { path: "/information", category: "public", file: "information.tsx" },
  {
    path: "/manga/$slug/",
    category: "public",
    file: "manga.$slug.index.tsx",
  },
  {
    path: "/manga/$slug/chapter/$chapterId",
    category: "public",
    file: "manga.$slug.chapter.$chapterId.tsx",
  },
  {
    path: "/media/covers/$coverId",
    category: "public",
    file: "media/covers.$coverId.ts",
  },
  {
    path: "/media/pages/$pageId",
    category: "public",
    file: "media/pages.$pageId.ts",
  },
  { path: "/sign-in", category: "guest-only", file: "sign-in.tsx" },
  { path: "/sign-up", category: "guest-only", file: "sign-up.tsx" },
  {
    path: "/forgot-password",
    category: "guest-only",
    file: "forgot-password.tsx",
  },
  {
    path: "/auth/callback",
    category: "authentication-callback",
    file: "auth.callback.tsx",
  },
  {
    path: "/auth/update-password",
    category: "recovery-session",
    file: "auth.update-password.tsx",
  },
  {
    path: "/auth/mfa",
    category: "mfa-transition",
    file: "auth.mfa.tsx",
  },
  {
    path: "/onboarding/profile",
    category: "profile-onboarding-only",
    file: "_authenticated/onboarding.profile.tsx",
  },
  {
    path: "/library",
    category: "authenticated-user",
    file: "_authenticated/library.tsx",
  },
  {
    path: "/settings",
    category: "authenticated-user",
    file: "_authenticated/settings.tsx",
  },
  {
    path: "/settings/",
    category: "authenticated-user",
    file: "_authenticated/settings.index.tsx",
  },
  {
    path: "/settings/security",
    category: "authenticated-user",
    file: "_authenticated/settings.security.tsx",
  },
  {
    path: "/admin/sign-in",
    category: "admin-entry",
    file: "admin.sign-in.tsx",
  },
  { path: "/admin", category: "admin-only", file: "admin.index.tsx" },
  { path: "/admin/", category: "admin-only", file: "admin.index.tsx" },
  { path: "/admin/manga", category: "admin-only", file: "admin.manga.tsx" },
  {
    path: "/admin/chapters",
    category: "admin-only",
    file: "admin.chapters.tsx",
  },
  {
    path: "/admin/uploads",
    category: "admin-only",
    file: "admin.uploads.tsx",
  },
  {
    path: "/admin/comments",
    category: "admin-only",
    file: "admin.comments.tsx",
  },
  { path: "/admin/users", category: "admin-only", file: "admin.users.tsx" },
  {
    path: "/admin/security",
    category: "admin-only",
    file: "admin.security.tsx",
  },
] as const;

/** Paths that must never be used as post-auth return destinations (loop risk). */
export const AUTH_RETURN_BLOCKLIST = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/auth/callback",
  "/auth/update-password",
  "/auth/mfa",
  "/admin/sign-in",
  "/onboarding/profile",
] as const;

export const SIGNED_OUT_ROUTE_ACCESS: RouteAccessSnapshot = {
  state: "signed_out",
  authenticated: false,
  profileComplete: false,
  admin: false,
  user: null,
};

export function resolveRouteAccessState(input: {
  authenticated: boolean;
  profileComplete: boolean;
  admin: boolean;
}): RouteAccessState {
  if (!input.authenticated) return "signed_out";
  if (!input.profileComplete) return "incomplete_profile";
  if (input.admin) return "complete_admin";
  return "complete_user";
}

function pathnameOnly(path: string): string {
  const noHash = path.split("#")[0] ?? path;
  const noQuery = noHash.split("?")[0] ?? noHash;
  if (noQuery.length > 1 && noQuery.endsWith("/")) {
    return noQuery.slice(0, -1);
  }
  return noQuery || "/";
}

/**
 * Safe internal return destination for post-login / post-onboarding navigation.
 * Rejects external URLs and auth/guest loop targets.
 * Does NOT broadly allow arbitrary /auth/* destinations.
 */
export function safeReturnPath(
  candidate: unknown,
  fallback: string = "/library",
): string {
  const safe = safeInternalPath(candidate, fallback);
  const path = pathnameOnly(safe);

  if (
    (AUTH_RETURN_BLOCKLIST as readonly string[]).includes(path) ||
    path.startsWith("/auth/")
  ) {
    return safeInternalPath(fallback, "/library");
  }

  return safe;
}

/**
 * Purpose-specific safe destination after MFA challenge (not a generic /auth allow-list).
 */
export function safeMfaReturnPath(
  candidate: unknown,
  fallback: string = "/library",
): string {
  return safeReturnPath(candidate, fallback);
}

export function decideGuestRouteAccess(state: RouteAccessState): RouteDecision {
  switch (state) {
    case "signed_out":
      return { action: "allow" };
    case "incomplete_profile":
      return { action: "redirect", to: "/onboarding/profile" };
    case "complete_user":
    case "complete_admin":
      return {
        action: "redirect",
        to: "/library",
        search: { tab: undefined },
      };
  }
}

/**
 * Recovery password page — authenticated recovery session verified server-side.
 * Signed-out users go to forgot-password. Ordinary sessions are rejected by the route.
 */
export function decideRecoveryRouteAccess(
  state: RouteAccessState,
): RouteDecision {
  switch (state) {
    case "signed_out":
      return { action: "redirect", to: "/forgot-password" };
    case "incomplete_profile":
    case "complete_user":
    case "complete_admin":
      return { action: "allow" };
  }
}

/**
 * MFA transition route — requires an authenticated AAL1 session (verified in route).
 */
export function decideMfaTransitionAccess(
  state: RouteAccessState,
): RouteDecision {
  switch (state) {
    case "signed_out":
      return {
        action: "redirect",
        to: "/sign-in",
        search: { redirect: undefined, error: undefined, message: undefined },
      };
    case "incomplete_profile":
    case "complete_user":
    case "complete_admin":
      return { action: "allow" };
  }
}

export function decideOnboardingAccess(input: {
  state: RouteAccessState;
  pendingDestination?: unknown;
}): RouteDecision {
  switch (input.state) {
    case "signed_out":
      return {
        action: "redirect",
        to: "/sign-in",
        search: {
          redirect: undefined,
          error: undefined,
          message: undefined,
        },
      };
    case "incomplete_profile":
      return { action: "allow" };
    case "complete_user":
    case "complete_admin": {
      const next = safeReturnPath(input.pendingDestination, "/library");
      if (next === "/library") {
        return {
          action: "redirect",
          to: "/library",
          search: { tab: undefined },
        };
      }
      return { action: "redirect", href: next };
    }
  }
}

export function decideAuthenticatedRouteAccess(input: {
  state: RouteAccessState;
  returnPath: string;
}): RouteDecision {
  switch (input.state) {
    case "signed_out":
      return {
        action: "redirect",
        to: "/sign-in",
        search: {
          redirect: safeReturnPath(input.returnPath, "/library"),
          error: undefined,
          message: undefined,
        },
      };
    case "incomplete_profile":
      return { action: "redirect", to: "/onboarding/profile" };
    case "complete_user":
    case "complete_admin":
      return { action: "allow" };
  }
}

/**
 * /admin/sign-in — entry page (form or denied UI). Never redirect-loop.
 */
export function decideAdminEntryAccess(input: {
  state: RouteAccessState;
}): RouteDecision {
  switch (input.state) {
    case "signed_out":
      return { action: "allow" };
    case "incomplete_profile":
      return { action: "redirect", to: "/onboarding/profile" };
    case "complete_user":
      return { action: "denied" };
    case "complete_admin":
      return { action: "redirect", to: "/admin" };
  }
}

/**
 * Protected /admin/* children (and /admin index). Not used for /admin/sign-in.
 * AAL2 is enforced by requireAdmin() / bootstrap — not by this UX helper alone.
 */
export function decideAdminRouteAccess(input: {
  state: RouteAccessState;
  pathname: string;
  searchStr?: string;
}): RouteDecision {
  switch (input.state) {
    case "signed_out": {
      const returnPath = safeReturnPath(
        `${input.pathname}${input.searchStr ?? ""}`,
        "/admin",
      );
      return {
        action: "redirect",
        to: "/admin/sign-in",
        search: {
          redirect: returnPath === "/admin" ? undefined : returnPath,
          denied: undefined,
          error: undefined,
        },
      };
    }
    case "incomplete_profile":
      return { action: "redirect", to: "/onboarding/profile" };
    case "complete_user":
      return {
        action: "redirect",
        to: "/admin/sign-in",
        search: { denied: "1", error: undefined, redirect: undefined },
      };
    case "complete_admin":
      return { action: "allow" };
  }
}

export function decideAuthCallbackDestination(input: {
  profileComplete: boolean;
  nextCandidate: unknown;
  mfa?: "continue" | "challenge" | "enroll";
}): RouteDecision {
  if (input.mfa === "challenge") {
    const next = safeMfaReturnPath(input.nextCandidate, "/library");
    return {
      action: "redirect",
      to: "/auth/mfa",
      search: {
        next: next === "/library" ? undefined : next,
        mode: "challenge",
      },
    };
  }

  if (input.mfa === "enroll") {
    return {
      action: "redirect",
      to: "/settings",
      search: { tab: "security", enroll: "1" },
    };
  }

  const next = safeReturnPath(input.nextCandidate, "/library");

  if (!input.profileComplete) {
    return {
      action: "redirect",
      to: "/onboarding/profile",
      search: next === "/library" ? undefined : { redirect: next },
    };
  }

  if (next === "/library") {
    return {
      action: "redirect",
      to: "/library",
      search: { tab: undefined },
    };
  }

  return { action: "redirect", href: next };
}

/** Presentation mapping for the admin sign-in / shell UI. */
export type AdminPortalAccess =
  | { status: "signed_out" }
  | { status: "incomplete_profile"; user: AuthUser }
  | { status: "forbidden"; user: AuthUser }
  | { status: "admin"; user: AuthUser };

export function toAdminPortalAccess(
  snapshot: RouteAccessSnapshot,
): AdminPortalAccess {
  if (snapshot.state === "signed_out" || !snapshot.user) {
    return { status: "signed_out" };
  }
  if (snapshot.state === "incomplete_profile") {
    return { status: "incomplete_profile", user: snapshot.user };
  }
  if (snapshot.state === "complete_admin") {
    return { status: "admin", user: snapshot.user };
  }
  return { status: "forbidden", user: snapshot.user };
}

/**
 * Which authorization helper future server operations must use.
 * Route guards improve UX only — they are not the security boundary.
 */
export const SERVER_OPERATION_AUTHZ_POLICY = {
  public: "No auth helper. Never trust client-supplied identity.",
  optionalUser: "optionalUser() — personalize when signed in; allow guests.",
  requireUser:
    "requireUser() — profile, library, and private user mutations. Ownership from session only.",
  requireAdmin:
    "requireAdmin() / requireAdminAal2() — admin portal bootstrap and privileged mutations. Roles from public.user_roles only; AAL2 required.",
} as const;
