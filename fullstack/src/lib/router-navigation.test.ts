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
    const rootSource = readFileSync(join(root, "routes", "__root.tsx"), "utf8");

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

  it("keeps the library shell visible while a tab transition loads", () => {
    const rootSource = readFileSync(join(root, "routes", "__root.tsx"), "utf8");
    const librarySource = readFileSync(
      join(root, "routes", "_authenticated", "library.tsx"),
      "utf8",
    );

    assert.match(rootSource, /isLibraryTabLoading/);
    assert.match(rootSource, /resolvedPathname === ["']\/library["']/);
    assert.match(librarySource, /isTabLoading/);
    assert.match(librarySource, /<OrbitalLoader \/>/);
    assert.match(librarySource, /min-h-80 place-items-center/);
  });

  it("keeps library navigation equal-width and moves account controls to settings", () => {
    const librarySource = readFileSync(
      join(root, "routes", "_authenticated", "library.tsx"),
      "utf8",
    );
    const settingsSource = readFileSync(
      join(root, "routes", "_authenticated", "settings.index.tsx"),
      "utf8",
    );

    assert.match(librarySource, /grid grid-cols-4 border-b/);
    assert.match(librarySource, /nym-info-nav-link__icon/);
    assert.match(librarySource, /LayoutDashboard/);
    assert.match(librarySource, /LibraryBig/);
    assert.doesNotMatch(librarySource, /LibraryProfileEditor/);
    assert.doesNotMatch(librarySource, /SecuritySettingsPanel/);
    assert.match(settingsSource, /Edit Profile/);
    assert.match(settingsSource, /Security/);
    assert.match(settingsSource, /search=\{\{ tab: id, enroll: undefined \}\}/);
    assert.match(settingsSource, /<AnimatePresence mode="wait"/);
  });

  it("maps the account menu and keeps admin conditional", () => {
    const menuSource = readFileSync(
      join(root, "components", "UserMenu.tsx"),
      "utf8",
    );

    assert.match(menuSource, /tab: "summary"[\s\S]*Profile/);
    assert.match(menuSource, /tab: "list"[\s\S]*My List/);
    assert.match(menuSource, /tab: "history"[\s\S]*Read History/);
    assert.match(menuSource, /to="\/settings"[\s\S]*Settings/);
    assert.match(menuSource, /\{admin \? \(/);
    assert.match(menuSource, /to="\/admin"/);
    assert.match(menuSource, /user\.username[\s\S]*user\.email/);
    assert.match(menuSource, /Light[\s\S]*Dark[\s\S]*System/);
    assert.match(menuSource, /Sign out/);
    assert.match(menuSource, /handleSignOut/);
    assert.match(menuSource, /const avatar = new Image\(\)/);
    assert.match(menuSource, /backgroundImage/);
    assert.doesNotMatch(menuSource, /<img/);
    assert.match(menuSource, /inline-flex size-9 cursor-pointer/);
    assert.match(menuSource, /size-7 place-items-center/);
    assert.match(menuSource, /\[&_\*\]:pointer-events-none/);
  });
});

describe("home route catalogue loading", () => {
  it("loads provider discovery in the route loader instead of a client-only query", () => {
    const source = readFileSync(join(root, "routes", "index.tsx"), "utf8");

    assert.match(source, /loader:\s*async/);
    assert.match(source, /getTrendingManga/);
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
    assert.match(search, /searchManga/);
    assert.match(search, /item\.genres/);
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
