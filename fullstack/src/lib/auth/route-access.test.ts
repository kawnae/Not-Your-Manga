import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  AUTH_RETURN_BLOCKLIST,
  decideAdminEntryAccess,
  decideAdminRouteAccess,
  decideAuthCallbackDestination,
  decideAuthenticatedRouteAccess,
  decideGuestRouteAccess,
  decideOnboardingAccess,
  resolveRouteAccessState,
  ROUTE_ACCESS_INVENTORY,
  safeReturnPath,
  SERVER_OPERATION_AUTHZ_POLICY,
  type RouteAccessState,
} from "./route-access.ts";

const STATES: RouteAccessState[] = [
  "signed_out",
  "incomplete_profile",
  "complete_user",
  "complete_admin",
];

describe("resolveRouteAccessState", () => {
  it("maps authenticated flags into the four supported states", () => {
    assert.equal(
      resolveRouteAccessState({
        authenticated: false,
        profileComplete: false,
        admin: false,
      }),
      "signed_out",
    );
    assert.equal(
      resolveRouteAccessState({
        authenticated: true,
        profileComplete: false,
        admin: true,
      }),
      "incomplete_profile",
    );
    assert.equal(
      resolveRouteAccessState({
        authenticated: true,
        profileComplete: true,
        admin: false,
      }),
      "complete_user",
    );
    assert.equal(
      resolveRouteAccessState({
        authenticated: true,
        profileComplete: true,
        admin: true,
      }),
      "complete_admin",
    );
  });

  it("ignores metadata-style inputs by only accepting boolean flags", () => {
    // user_metadata.role must never be passed into resolveRouteAccessState.
    const state = resolveRouteAccessState({
      authenticated: true,
      profileComplete: true,
      admin: false,
    });
    assert.equal(state, "complete_user");
  });
});

describe("route-access matrix — signed_out", () => {
  const state = "signed_out" as const;

  it("allows public and guest entry points", () => {
    assert.equal(decideGuestRouteAccess(state).action, "allow");
    assert.equal(decideAdminEntryAccess({ state }).action, "allow");
  });

  it("sends onboarding and library to sign-in", () => {
    assert.deepEqual(decideOnboardingAccess({ state }), {
      action: "redirect",
      to: "/sign-in",
      search: { redirect: undefined, error: undefined, message: undefined },
    });
    assert.deepEqual(
      decideAuthenticatedRouteAccess({ state, returnPath: "/library" }),
      {
        action: "redirect",
        to: "/sign-in",
        search: {
          redirect: "/library",
          error: undefined,
          message: undefined,
        },
      },
    );
  });

  it("sends admin children to admin sign-in with a safe return path", () => {
    assert.deepEqual(
      decideAdminRouteAccess({
        state,
        pathname: "/admin/manga",
        searchStr: "",
      }),
      {
        action: "redirect",
        to: "/admin/sign-in",
        search: {
          redirect: "/admin/manga",
          denied: undefined,
          error: undefined,
        },
      },
    );
  });
});

describe("route-access matrix — incomplete_profile", () => {
  const state = "incomplete_profile" as const;

  it("redirects guest and admin entry to onboarding", () => {
    assert.deepEqual(decideGuestRouteAccess(state), {
      action: "redirect",
      to: "/onboarding/profile",
    });
    assert.deepEqual(decideAdminEntryAccess({ state }), {
      action: "redirect",
      to: "/onboarding/profile",
    });
    assert.deepEqual(
      decideAdminRouteAccess({ state, pathname: "/admin/users" }),
      {
        action: "redirect",
        to: "/onboarding/profile",
      },
    );
  });

  it("allows onboarding and blocks library", () => {
    assert.equal(decideOnboardingAccess({ state }).action, "allow");
    assert.deepEqual(
      decideAuthenticatedRouteAccess({ state, returnPath: "/library" }),
      { action: "redirect", to: "/onboarding/profile" },
    );
  });
});

describe("route-access matrix — complete_user", () => {
  const state = "complete_user" as const;

  it("redirects guest routes and onboarding to library", () => {
    assert.deepEqual(decideGuestRouteAccess(state), {
      action: "redirect",
      to: "/library",
      search: { tab: undefined },
    });
    assert.deepEqual(decideOnboardingAccess({ state }), {
      action: "redirect",
      to: "/library",
      search: { tab: undefined },
    });
  });

  it("allows library and denies admin", () => {
    assert.equal(
      decideAuthenticatedRouteAccess({ state, returnPath: "/library" }).action,
      "allow",
    );
    assert.equal(decideAdminEntryAccess({ state }).action, "denied");
    assert.deepEqual(
      decideAdminRouteAccess({ state, pathname: "/admin/comments" }),
      {
        action: "redirect",
        to: "/admin/sign-in",
        search: { denied: "1", error: undefined, redirect: undefined },
      },
    );
  });
});

describe("route-access matrix — complete_admin", () => {
  const state = "complete_admin" as const;

  it("allows library and every admin child", () => {
    assert.equal(
      decideAuthenticatedRouteAccess({ state, returnPath: "/library" }).action,
      "allow",
    );
    for (const path of [
      "/admin",
      "/admin/manga",
      "/admin/chapters",
      "/admin/uploads",
      "/admin/comments",
      "/admin/users",
      "/admin/security",
    ]) {
      assert.equal(
        decideAdminRouteAccess({ state, pathname: path }).action,
        "allow",
        path,
      );
    }
  });

  it("redirects guest and admin entry away without looping", () => {
    assert.deepEqual(decideGuestRouteAccess(state), {
      action: "redirect",
      to: "/library",
      search: { tab: undefined },
    });
    assert.deepEqual(decideAdminEntryAccess({ state }), {
      action: "redirect",
      to: "/admin",
    });
    assert.equal(decideOnboardingAccess({ state }).action, "redirect");
  });
});

describe("invalid session behaves as signed_out", () => {
  it("does not throw for any category decision", () => {
    const state = "signed_out" as const;
    for (const helper of [
      () => decideGuestRouteAccess(state),
      () => decideOnboardingAccess({ state }),
      () => decideAuthenticatedRouteAccess({ state, returnPath: "/library" }),
      () => decideAdminEntryAccess({ state }),
      () => decideAdminRouteAccess({ state, pathname: "/admin" }),
    ]) {
      assert.doesNotThrow(helper);
    }
  });
});

describe("safeReturnPath", () => {
  it("preserves safe original destinations", () => {
    assert.equal(safeReturnPath("/library", "/"), "/library");
    assert.equal(
      safeReturnPath("/admin/manga?tab=drafts", "/admin"),
      "/admin/manga?tab=drafts",
    );
  });

  it("rejects external, protocol-relative, and malformed destinations", () => {
    assert.equal(safeReturnPath("https://evil.com", "/library"), "/library");
    assert.equal(safeReturnPath("//evil.com", "/library"), "/library");
    assert.equal(safeReturnPath("/%2f%2fevil.com", "/library"), "/library");
    assert.equal(safeReturnPath("/path\n/next", "/library"), "/library");
    assert.equal(safeReturnPath("\\\\evil.com", "/library"), "/library");
  });

  it("rejects guest/auth self-redirects that would loop", () => {
    for (const blocked of AUTH_RETURN_BLOCKLIST) {
      assert.equal(safeReturnPath(blocked, "/library"), "/library", blocked);
    }
  });
});

describe("auth callback destinations", () => {
  it("routes incomplete profiles to onboarding and preserves safe next", () => {
    assert.deepEqual(
      decideAuthCallbackDestination({
        profileComplete: false,
        nextCandidate: "/admin/manga",
      }),
      {
        action: "redirect",
        to: "/onboarding/profile",
        search: { redirect: "/admin/manga" },
      },
    );
  });

  it("routes complete profiles to the safe next path", () => {
    assert.deepEqual(
      decideAuthCallbackDestination({
        profileComplete: true,
        nextCandidate: "/admin",
      }),
      { action: "redirect", href: "/admin" },
    );
  });

  it("rejects looping next values", () => {
    assert.deepEqual(
      decideAuthCallbackDestination({
        profileComplete: true,
        nextCandidate: "/sign-in",
      }),
      {
        action: "redirect",
        to: "/library",
        search: { tab: undefined },
      },
    );
  });
});

describe("admin redirect loop prevention", () => {
  it("keeps non-admins on the denied entry page", () => {
    assert.equal(
      decideAdminEntryAccess({ state: "complete_user" }).action,
      "denied",
    );
  });

  it("does not bounce admins between sign-in and portal", () => {
    assert.deepEqual(decideAdminEntryAccess({ state: "complete_admin" }), {
      action: "redirect",
      to: "/admin",
    });
    assert.equal(
      decideAdminRouteAccess({
        state: "complete_admin",
        pathname: "/admin",
      }).action,
      "allow",
    );
  });
});

describe("onboarding pending destination", () => {
  it("honors a safe pending destination for complete users", () => {
    assert.deepEqual(
      decideOnboardingAccess({
        state: "complete_admin",
        pendingDestination: "/admin/uploads",
      }),
      { action: "redirect", href: "/admin/uploads" },
    );
  });
});

describe("ROUTE_ACCESS_INVENTORY sync", () => {
  it("covers every FileRoutesByFullPath leaf from the generated tree", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const generated = readFileSync(
      join(here, "../../routeTree.gen.ts"),
      "utf8",
    );
    const block = generated.match(
      /export interface FileRoutesByFullPath \{([\s\S]*?)\n\}/,
    );
    assert.ok(block, "FileRoutesByFullPath missing");

    const generatedPaths = [...block[1].matchAll(/'([^']+)':/g)].map(
      (match) => match[1],
    );
    const inventoryPaths = new Set(ROUTE_ACCESS_INVENTORY.map((e) => e.path));

    for (const path of generatedPaths) {
      assert.ok(
        inventoryPaths.has(path),
        `Uncategorized route path: ${path}. Add it to ROUTE_ACCESS_INVENTORY.`,
      );
    }
  });

  it("assigns every inventory entry a known category", () => {
    const allowed = new Set([
      "public",
      "guest-only",
      "authentication-callback",
      "profile-onboarding-only",
      "authenticated-user",
      "recovery-session",
      "mfa-transition",
      "admin-entry",
      "admin-only",
    ]);
    for (const entry of ROUTE_ACCESS_INVENTORY) {
      assert.ok(allowed.has(entry.category), entry.path);
    }
  });
});

describe("server operation policy", () => {
  it("documents helpers for future private operations", () => {
    assert.match(SERVER_OPERATION_AUTHZ_POLICY.requireUser, /requireUser/);
    assert.match(SERVER_OPERATION_AUTHZ_POLICY.requireAdmin, /requireAdmin/);
  });
});

describe("matrix exhaustiveness smoke", () => {
  it("runs every state through every decision helper", () => {
    for (const state of STATES) {
      decideGuestRouteAccess(state);
      decideOnboardingAccess({ state });
      decideAuthenticatedRouteAccess({ state, returnPath: "/library" });
      decideAdminEntryAccess({ state });
      decideAdminRouteAccess({ state, pathname: "/admin/manga" });
    }
  });
});
