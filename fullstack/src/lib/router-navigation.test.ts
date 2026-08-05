import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("router navigation performance defaults", () => {
  it("preloads routes on link intent and reuses preloaded loader data", () => {
    const source = readFileSync(join(root, "router.tsx"), "utf8");

    assert.match(source, /defaultPreload:\s*["']intent["']/);
    assert.match(source, /defaultPreloadStaleTime:\s*30_000/);
    assert.doesNotMatch(source, /defaultPreloadStaleTime:\s*0\b/);
  });

  it("shows route progress feedback without long pending flashes", () => {
    const routerSource = readFileSync(join(root, "router.tsx"), "utf8");
    const rootSource = readFileSync(
      join(root, "routes", "__root.tsx"),
      "utf8",
    );

    assert.match(routerSource, /defaultPendingMs:\s*150/);
    assert.match(routerSource, /defaultPendingMinMs:\s*0/);
    assert.match(rootSource, /RoutePendingScreen/);

    const pendingLoader = readFileSync(
      join(root, "components", "RoutePendingLoader.tsx"),
      "utf8",
    );
    const orbitalLoader = readFileSync(
      join(root, "components", "ui", "orbital-loader.tsx"),
      "utf8",
    );
    assert.match(pendingLoader, /PublicPageShell/);
    assert.match(pendingLoader, /SiteHeader|AdminShell/);
    assert.match(orbitalLoader, /border-t-black dark:border-t-white/);
    assert.match(rootSource, /isLoading \?/);
  });
});

describe("home route catalogue loading", () => {
  it("loads published manga in the route loader instead of client-only query", () => {
    const source = readFileSync(join(root, "routes", "index.tsx"), "utf8");

    assert.match(source, /loader:\s*async/);
    assert.match(source, /listPublishedManga/);
    assert.match(source, /Route\.useLoaderData\(\)/);
    assert.doesNotMatch(source, /useQuery/);
  });
});

describe("catalogue route loaders", () => {
  it("loads browse and search data in route loaders", () => {
    const browse = readFileSync(join(root, "routes", "browse.tsx"), "utf8");
    const search = readFileSync(join(root, "routes", "search.tsx"), "utf8");

    assert.match(browse, /loader:\s*async/);
    assert.match(browse, /Route\.useLoaderData\(\)/);
    assert.doesNotMatch(browse, /useQuery/);

    assert.match(search, /loader:\s*async/);
    assert.match(search, /listPublicGenres/);
    assert.match(search, /Route\.useLoaderData\(\)/);
    assert.doesNotMatch(search, /useQuery/);
  });
});

describe("admin portal navigation performance", () => {
  it("reuses bootstrap authorization between admin tabs", () => {
    const admin = readFileSync(join(root, "routes", "admin.tsx"), "utf8");
    const cache = readFileSync(
      join(root, "lib", "auth", "route-access-cache.ts"),
      "utf8",
    );

    assert.match(admin, /staleTime:\s*60_000/);
    assert.match(admin, /readAdminBootstrapCache/);
    assert.match(cache, /routeAccessCacheKey/);
    assert.match(cache, /invalidateAdminBootstrapCache/);
  });
});
