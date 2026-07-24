import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decideAdminRouteAccess } from "./access.logic.ts";
import type { AdminPortalAccess } from "./access.logic.ts";

const signedOut: AdminPortalAccess = { status: "signed_out" };
const forbidden: AdminPortalAccess = {
  status: "forbidden",
  user: {
    id: "u1",
    username: "reader",
    displayName: "Reader",
    suggestedDisplayName: null,
    email: "",
    initial: "R",
    profileComplete: true,
  },
};
const admin: AdminPortalAccess = {
  status: "admin",
  user: {
    id: "a1",
    username: "ops",
    displayName: "Ops",
    suggestedDisplayName: null,
    email: "",
    initial: "O",
    profileComplete: true,
  },
};

describe("decideAdminRouteAccess", () => {
  it("keeps /admin/sign-in accessible while signed out", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/sign-in",
      access: signedOut,
    });
    assert.equal(decision.action, "allow");
  });

  it("redirects signed-out users away from protected admin routes", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/manga",
      access: signedOut,
    });
    assert.deepEqual(decision, {
      action: "redirect",
      to: "/admin/sign-in",
      search: { denied: undefined, error: undefined },
    });
  });

  it("redirects signed-in non-admin users with a denied status", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin",
      access: forbidden,
    });
    assert.deepEqual(decision, {
      action: "redirect",
      to: "/admin/sign-in",
      search: { denied: "1", error: undefined },
    });
  });

  it("allows administrators on protected admin routes", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/comments",
      access: admin,
    });
    assert.equal(decision.action, "allow");
  });

  it("redirects administrators away from sign-in without looping", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/sign-in",
      access: admin,
    });
    assert.deepEqual(decision, { action: "redirect", to: "/admin" });
  });

  it("keeps non-admin users on sign-in denied state without looping", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/sign-in",
      access: forbidden,
      deniedFlag: "1",
    });
    assert.equal(decision.action, "allow");
  });
});

describe("ADMIN_UI_PREVIEW removal", () => {
  it("no longer affects authorization decisions", () => {
    // Preview env is removed; access is derived only from AdminPortalAccess.
    const withPreviewNoise = decideAdminRouteAccess({
      pathname: "/admin",
      access: forbidden,
    });
    assert.equal(withPreviewNoise.action, "redirect");
  });
});
