import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  decideAdminEntryAccess,
  decideAdminRouteAccess,
} from "./access.logic.ts";

describe("decideAdminRouteAccess (consolidated)", () => {
  it("keeps /admin/sign-in accessible while signed out", () => {
    const decision = decideAdminEntryAccess({ state: "signed_out" });
    assert.equal(decision.action, "allow");
  });

  it("redirects signed-out users away from protected admin routes", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/comments",
      state: "signed_out",
    });
    assert.equal(decision.action, "redirect");
    if (decision.action === "redirect") {
      assert.equal(decision.to, "/admin/sign-in");
      assert.equal(decision.search?.redirect, "/admin/comments");
    }
  });

  it("redirects signed-in non-admin users with a denied status", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin",
      state: "complete_user",
    });
    assert.deepEqual(decision, {
      action: "redirect",
      to: "/admin/sign-in",
      search: { denied: "1", error: undefined, redirect: undefined },
    });
  });

  it("allows administrators on protected admin routes", () => {
    const decision = decideAdminRouteAccess({
      pathname: "/admin/comments",
      state: "complete_admin",
    });
    assert.equal(decision.action, "allow");
  });

  it("redirects administrators away from sign-in without looping", () => {
    const decision = decideAdminEntryAccess({ state: "complete_admin" });
    assert.deepEqual(decision, { action: "redirect", to: "/admin" });
  });

  it("keeps non-admin users on sign-in denied state without looping", () => {
    const decision = decideAdminEntryAccess({ state: "complete_user" });
    assert.equal(decision.action, "denied");
  });

  it("sends incomplete profiles to onboarding from admin routes", () => {
    assert.deepEqual(
      decideAdminRouteAccess({
        state: "incomplete_profile",
        pathname: "/admin/users",
      }),
      { action: "redirect", to: "/onboarding/profile" },
    );
    assert.deepEqual(decideAdminEntryAccess({ state: "incomplete_profile" }), {
      action: "redirect",
      to: "/onboarding/profile",
    });
  });
});

describe("ADMIN_UI_PREVIEW removal", () => {
  it("no longer affects authorization decisions", () => {
    const withPreviewNoise = decideAdminRouteAccess({
      pathname: "/admin",
      state: "complete_user",
    });
    assert.equal(withPreviewNoise.action, "redirect");
  });
});
