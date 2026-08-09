import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { routeAccessCacheKey } from "./route-access-cache-key.ts";

describe("routeAccessCacheKey", () => {
  it("shares one cache bucket across admin portal tabs", () => {
    assert.equal(routeAccessCacheKey("/admin"), "/admin");
    assert.equal(routeAccessCacheKey("/admin/comments"), "/admin");
    assert.equal(routeAccessCacheKey("/admin/users"), "/admin");
  });

  it("keeps admin sign-in isolated from the protected portal bucket", () => {
    assert.equal(routeAccessCacheKey("/admin/sign-in"), "/admin/sign-in");
  });

  it("shares one cache bucket across normal app pages", () => {
    assert.equal(routeAccessCacheKey("/"), "@session");
    assert.equal(routeAccessCacheKey("/library"), "@session");
    assert.equal(routeAccessCacheKey("/browse"), "@session");
    assert.equal(routeAccessCacheKey("/search"), "@session");
  });

  it("keeps auth entry routes pathname-specific", () => {
    assert.equal(routeAccessCacheKey("/sign-in"), "/sign-in");
    assert.equal(
      routeAccessCacheKey("/onboarding/profile"),
      "/onboarding/profile",
    );
  });
});
