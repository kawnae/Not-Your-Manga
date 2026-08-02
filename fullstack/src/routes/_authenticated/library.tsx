import { useEffect, useMemo, useState } from "react";
import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  UserRoundPen,
  BookOpen,
  Settings,
  Save,
  Menu,
  X,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { CommunityStatusBanner } from "@/components/community/CommunityStatusBanner";
import {
  SecuritySettingsPanel,
  type SecuritySettingsLoadResult,
} from "@/components/security/SecuritySettingsPanel";
import {
  listLibrary,
  listPublicGenres,
} from "@/features/catalogue/public-catalogue.functions";
import type {
  PublicGenre,
  PublicLibraryItem,
} from "@/features/catalogue/public-catalogue.types";
import { useAuth } from "@/lib/auth";
import { NOINDEX_ROBOTS, toAbsolutePublicUrl } from "@/lib/seo/public-url";
import {
  checkUsernameAvailability,
  requireUser,
  updateCurrentUserProfile,
} from "@/lib/auth.functions";
import { getSecuritySettings } from "@/lib/auth/mfa.functions";
import { invalidateRouteAccessCache } from "@/lib/auth/route-access-cache";

function sidebarFromTab(tab: string | undefined) {
  if (tab === "edit-profile") return "Edit Profile";
  if (tab === "security") return "Security Settings";
  return "My Library";
}

export const Route = createFileRoute("/_authenticated/library")({
  ssr: true,
  // Tab search must not re-run the loader — sidebar switches are optimistic.
  loaderDeps: () => ({}),
  staleTime: 30_000,
  loader: async () => {
    const userResult = await requireUser();
    if (!userResult.ok) {
      throw redirect({
        to: "/sign-in",
        search: {
          redirect: "/library",
          error: undefined,
          message: undefined,
        },
      });
    }

    const [libraryResult, genresResult, securityResult] = await Promise.all([
      listLibrary(),
      listPublicGenres(),
      getSecuritySettings(),
    ]);

    if (!libraryResult.ok) {
      throw new Error(libraryResult.error.message);
    }
    if (!genresResult.ok) {
      throw new Error(genresResult.error.message);
    }

    return {
      user: userResult.user,
      library: libraryResult.data,
      genres: genresResult.data,
      securitySettings: securityResult as SecuritySettingsLoadResult,
    };
  },
  validateSearch: (search: Record<string, unknown>) => ({
    tab: typeof search.tab === "string" ? search.tab : undefined,
  }),
  head: () => ({
    meta: [
      { title: "My Library — NotYourManga" },
      {
        name: "description",
        content:
          "Your personal manga library. Track what you're reading, what you've completed, and what's on your list.",
      },
      { property: "og:title", content: "My Library — NotYourManga" },
      { name: "robots", content: NOINDEX_ROBOTS },
    ],
    links: [{ rel: "canonical", href: toAbsolutePublicUrl("/library") }],
  }),
  component: LibraryPage,
});

const sidebarItems = [
  { label: "My Library", icon: BookOpen },
  { label: "Edit Profile", icon: UserRoundPen },
  { label: "Security Settings", icon: Settings },
] as const;

const libraryTabs = ["All", "Reading", "Completed"] as const;
const sortOptions = [
  "Recently updated",
  "Recently added",
  "Recently read",
] as const;

function libraryStats(items: PublicLibraryItem[]) {
  const inProgress = items.filter((item) => item.progress).length;
  return [
    { label: "Titles", value: String(items.length) },
    { label: "In progress", value: String(inProgress) },
  ];
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function LibraryPage() {
  const loaderData = Route.useLoaderData();
  const { library, genres, user: loaderUser, securitySettings } = loaderData;
  const { user: authUser } = useAuth();
  const user = authUser ?? loaderUser;
  const stats = libraryStats(library);
  const navigate = useNavigate({ from: Route.fullPath });
  const { tab: searchTab } = Route.useSearch();
  const isAdmin = useRouteContext({
    from: "__root__",
    select: (ctx) => ctx.routeAccess.admin,
  });
  const [activeTab, setActiveTab] =
    useState<(typeof libraryTabs)[number]>("All");
  const [activeSort, setActiveSort] =
    useState<(typeof sortOptions)[number]>("Recently updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  // Optimistic local tab (same pattern as /information) — URL syncs after paint.
  const [activeSidebar, setActiveSidebar] = useState(() =>
    sidebarFromTab(searchTab),
  );
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);
  const isEditProfile = activeSidebar === "Edit Profile";
  const isSecuritySettings = activeSidebar === "Security Settings";

  useEffect(() => {
    setActiveSidebar(sidebarFromTab(searchTab));
  }, [searchTab]);

  function selectSidebar(label: string) {
    if (label === activeSidebar) return;
    setActiveSidebar(label);
    void navigate({
      search: (prev) => ({
        ...prev,
        tab:
          label === "Edit Profile"
            ? "edit-profile"
            : label === "Security Settings"
              ? "security"
              : undefined,
      }),
      replace: true,
    });
  }

  const activeFilterCount = selectedGenres.length + (minRating > 0 ? 1 : 0);

  const titles = useMemo(() => {
    let items = [...library];

    if (activeTab === "Reading") {
      items = items.filter((item) => item.progress && !item.progress.completed);
    } else if (activeTab === "Completed") {
      items = items.filter((item) => item.progress?.completed);
    }

    const q = query.trim().toLowerCase();
    items = items.filter((item) => {
      const m = item.manga;
      if (q) {
        const hit =
          m.title.toLowerCase().includes(q) ||
          m.author.toLowerCase().includes(q) ||
          m.genres.some((g: PublicGenre) => g.name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (
        selectedGenres.length &&
        !selectedGenres.every((g) =>
          m.genres.some((mg: PublicGenre) => mg.name === g),
        )
      ) {
        return false;
      }
      if (minRating > 0) {
        if (m.ratingAverage == null || m.ratingAverage < minRating) {
          return false;
        }
      }
      return true;
    });

    items.sort((a, b) => {
      if (activeSort === "Recently added") {
        return (b.bookmarkedAt ?? "").localeCompare(a.bookmarkedAt ?? "");
      }
      if (activeSort === "Recently read") {
        const aTime = a.progress?.updatedAt ?? "";
        const bTime = b.progress?.updatedAt ?? "";
        return bTime.localeCompare(aTime);
      }
      const aUpdated = a.manga.latestChapter?.publishedAt ?? "";
      const bUpdated = b.manga.latestChapter?.publishedAt ?? "";
      return bUpdated.localeCompare(aUpdated);
    });

    return items;
  }, [library, activeTab, query, selectedGenres, minRating, activeSort]);

  function toggle<T extends string>(
    setter: (v: string[]) => void,
    list: string[],
    v: T,
  ) {
    setter(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  }

  function clearFilters() {
    setSelectedGenres([]);
    setMinRating(0);
  }

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <SiteHeader />

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4">
          <CommunityStatusBanner />
        </div>
        {/* Profile banner */}
        <section className="rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-7">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="flex min-w-0 items-center gap-4 sm:gap-5">
              <div
                aria-hidden
                className="grid h-16 w-16 shrink-0 place-items-center rounded-full text-xl font-semibold text-primary-foreground sm:h-20 sm:w-20 sm:text-2xl"
                style={{
                  background:
                    "linear-gradient(135deg, var(--primary), var(--accent))",
                }}
              >
                {(user.displayName ?? user.username ?? user.email ?? "?")
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold sm:text-2xl">
                  {user.displayName ?? user.username ?? "Reader"}
                </h1>
                <p className="mt-1 font-meta text-xs text-muted-foreground sm:text-sm">
                  {user.username ? `@${user.username}` : user.email}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-4 sm:gap-6 lg:border-l lg:border-black/10 lg:pl-8 dark:lg:border-white/10">
              {stats.map((s) => (
                <div key={s.label} className="min-w-0">
                  <dt className="font-meta text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    {s.label}
                  </dt>
                  <dd className="mt-1 text-lg font-semibold text-foreground sm:text-xl">
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Mobile sidebar toggle */}
        <div className="mt-6 lg:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 py-2 text-sm text-foreground"
          >
            <Menu className="h-4 w-4" strokeWidth={1.5} />
            Profile menu
          </button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Sidebar (desktop) */}
          <aside className="hidden lg:block">
            <nav className="sticky top-20 rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-2">
              <SidebarList active={activeSidebar} onSelect={selectSidebar} />
            </nav>
          </aside>

          {/* Sidebar (mobile drawer) */}
          {sidebarOpen && (
            <div className="fixed inset-0 z-40 lg:hidden">
              <div
                className="absolute inset-0 bg-[rgb(var(--overlay)/0.6)]"
                onClick={() => setSidebarOpen(false)}
              />
              <aside className="absolute left-0 top-0 h-full w-72 max-w-[85%] overflow-y-auto border-r border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-3">
                <div className="mb-2 flex items-center justify-between px-2 py-1">
                  <span className="text-sm font-semibold">Profile</span>
                  <button
                    aria-label="Close menu"
                    onClick={() => setSidebarOpen(false)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-neutral-100 hover:text-foreground dark:hover:bg-white/10"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
                <SidebarList
                  active={activeSidebar}
                  onSelect={(l) => {
                    selectSidebar(l);
                    setSidebarOpen(false);
                  }}
                />
              </aside>
            </div>
          )}

          {/* Main */}
          <main id="main-content" className="min-w-0">
            <header className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold sm:text-3xl">
                  {isEditProfile
                    ? "Edit Profile"
                    : isSecuritySettings
                      ? "Security Settings"
                      : "My Library"}
                </h2>
                <p className="mt-1 font-meta text-sm text-muted-foreground">
                  {isEditProfile
                    ? "Update how you appear across NotYourManga."
                    : isSecuritySettings
                      ? isAdmin
                        ? "Admin account security is managed in the admin portal."
                        : "Manage multi-factor authentication and signed-in devices."
                      : `${titles.length} titles in your library`}
                </p>
              </div>
            </header>

            {isEditProfile ? (
              <LibraryProfileEditor />
            ) : isSecuritySettings ? (
              isAdmin ? (
                <section className="mt-6 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-7">
                  <h3 className="text-lg font-semibold text-foreground">
                    Use the admin portal
                  </h3>
                  <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                    Because this account has admin access, MFA and signed-in
                    devices are managed in the admin security page instead of
                    here.
                  </p>
                  <Link
                    to="/admin/security"
                    search={{ enroll: undefined }}
                    className="mt-5 inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                  >
                    Open admin security
                  </Link>
                </section>
              ) : (
                <SecuritySettingsPanel
                  showIntro={false}
                  initialResult={securitySettings}
                />
              )
            ) : (
              <>
                {/* Tabs */}
                <div className="mt-5 -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                  {libraryTabs.map((t) => {
                    const isActive = t === activeTab;
                    return (
                      <button
                        key={t}
                        onClick={() => setActiveTab(t)}
                        className={
                          "whitespace-nowrap rounded-md px-3.5 py-1.5 font-meta text-sm transition " +
                          (isActive
                            ? "bg-secondary/15 text-secondary"
                            : "text-muted-foreground hover:bg-neutral-100 hover:text-foreground dark:hover:bg-white/10")
                        }
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>

                {/* Search + filters row */}
                <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto]">
                  <div className="relative min-w-0">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      strokeWidth={1.5}
                    />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search titles in your library…"
                      className="h-10 w-full rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                    />
                  </div>
                  <button
                    onClick={() => setFiltersOpen((v) => !v)}
                    aria-expanded={filtersOpen}
                    className={
                      "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-3.5 text-sm transition " +
                      (filtersOpen || activeFilterCount > 0
                        ? "border-secondary/50 bg-secondary/10 text-secondary"
                        : "border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 text-foreground hover:border-secondary/40 hover:text-secondary")
                    }
                  >
                    <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} />
                    Advanced filters
                    {activeFilterCount > 0 && (
                      <span className="ml-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {filtersOpen && (
                  <div className="mt-4 space-y-5 rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-4 sm:p-5">
                    <FilterGroup label="Genres">
                      <div className="flex flex-wrap gap-2">
                        {genres.map((g: PublicGenre) => {
                          const on = selectedGenres.includes(g.name);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() =>
                                toggle(
                                  setSelectedGenres,
                                  selectedGenres,
                                  g.name,
                                )
                              }
                              className={
                                "rounded-full border px-3 py-1 font-meta text-xs transition " +
                                (on
                                  ? "border-accent/50 bg-secondary/15 text-secondary"
                                  : "border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 text-muted-foreground hover:text-foreground")
                              }
                            >
                              {g.name}
                            </button>
                          );
                        })}
                      </div>
                    </FilterGroup>

                    <div className="grid gap-5 sm:grid-cols-1">
                      <FilterGroup
                        label={`Min rating: ${minRating.toFixed(1)}`}
                      >
                        <input
                          type="range"
                          min={0}
                          max={5}
                          step={0.5}
                          value={minRating}
                          onChange={(e) => setMinRating(Number(e.target.value))}
                          className="w-full accent-primary"
                        />
                      </FilterGroup>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <p className="font-meta text-xs text-muted-foreground">
                        {activeFilterCount} filter
                        {activeFilterCount === 1 ? "" : "s"} applied
                      </p>
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 py-1.5 font-meta text-xs text-foreground transition hover:border-secondary/40 hover:text-secondary"
                      >
                        Clear all
                      </button>
                    </div>
                  </div>
                )}

                {/* Sort + view toggle */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {sortOptions.map((s) => {
                      const isActive = s === activeSort;
                      return (
                        <button
                          key={s}
                          onClick={() => setActiveSort(s)}
                          className={
                            "rounded-full border px-3 py-1 font-meta text-xs transition " +
                            (isActive
                              ? "border-secondary/50 bg-secondary/10 text-secondary"
                              : "border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 text-muted-foreground hover:text-foreground")
                          }
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 p-1">
                    <button
                      aria-label="Grid view"
                      onClick={() => setView("grid")}
                      className={
                        "rounded p-1.5 transition " +
                        (view === "grid"
                          ? "bg-secondary/15 text-secondary"
                          : "text-muted-foreground hover:text-foreground")
                      }
                    >
                      <LayoutGrid className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                    <button
                      aria-label="List view"
                      onClick={() => setView("list")}
                      className={
                        "rounded p-1.5 transition " +
                        (view === "list"
                          ? "bg-secondary/15 text-secondary"
                          : "text-muted-foreground hover:text-foreground")
                      }
                    >
                      <List className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                {titles.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-10 text-center">
                    <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
                      {library.length === 0 ? "Empty library" : "No matches"}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {library.length === 0
                        ? "Bookmark titles from the catalogue to see them here."
                        : "Try adjusting your search or filters."}
                    </p>
                    {library.length === 0 ? (
                      <Link
                        to="/"
                        className="mt-4 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                      >
                        Browse catalogue
                      </Link>
                    ) : null}
                  </div>
                ) : view === "grid" ? (
                  <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                    {titles.map((item) => (
                      <li key={item.manga.id}>
                        <LibraryCard item={item} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="mt-6 divide-y divide-black/10 rounded-xl border border-black/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#262626]">
                    {titles.map((item) => (
                      <li key={item.manga.id}>
                        <LibraryRow item={item} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </main>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}

function SidebarList({
  active,
  onSelect,
}: {
  active: string;
  onSelect: (label: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {sidebarItems.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.label;
        return (
          <li key={item.label}>
            <button
              onClick={() => onSelect(item.label)}
              className={
                "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left font-meta text-sm transition " +
                (isActive
                  ? "bg-secondary/15 text-secondary"
                  : "text-muted-foreground hover:bg-neutral-100 hover:text-foreground dark:hover:bg-white/10")
              }
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span className="truncate">{item.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function LibraryCard({ item }: { item: PublicLibraryItem }) {
  const { manga, progress } = item;
  const latest = manga.latestChapter;
  return (
    <Link
      to="/manga/$slug"
      params={{ slug: manga.slug }}
      className="group block"
    >
      <div className="overflow-hidden rounded-md bg-neutral-100 dark:bg-white/5">
        <div className="aspect-[3/4] w-full overflow-hidden">
          {manga.coverUrl ? (
            <img
              src={manga.coverUrl}
              alt={manga.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-neutral-100 font-meta text-[10px] text-muted-foreground dark:bg-white/5">
              No cover
            </div>
          )}
        </div>
        {progress ? (
          <div className="h-0.5 w-full bg-neutral-200 dark:bg-white/10">
            <div className="h-full bg-primary" style={{ width: "100%" }} />
          </div>
        ) : null}
      </div>
      <div className="mt-2.5 space-y-1">
        <h3 className="line-clamp-2 text-sm font-medium text-foreground group-hover:text-secondary">
          {manga.title}
        </h3>
        <p className="font-meta text-[11px] text-muted-foreground">
          {progress
            ? `Ch. ${progress.chapterNumber} · p. ${progress.lastPageNumber}`
            : latest
              ? `Ch. ${latest.chapterNumber}`
              : "No chapters yet"}
        </p>
        <p className="font-meta text-[11px] text-muted-foreground">
          Updated{" "}
          {formatDate(
            progress?.updatedAt ?? latest?.publishedAt ?? item.bookmarkedAt,
          )}
        </p>
      </div>
    </Link>
  );
}

function LibraryRow({ item }: { item: PublicLibraryItem }) {
  const { manga, progress } = item;
  const latest = manga.latestChapter;
  return (
    <Link
      to="/manga/$slug"
      params={{ slug: manga.slug }}
      className="flex items-center gap-4 p-3 transition hover:bg-neutral-100/80 dark:hover:bg-white/5"
    >
      <div className="h-16 w-12 shrink-0 overflow-hidden rounded bg-neutral-100 dark:bg-white/5">
        {manga.coverUrl ? (
          <img
            src={manga.coverUrl}
            alt={manga.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-neutral-100 font-meta text-[8px] text-muted-foreground dark:bg-white/5">
            —
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-medium text-foreground">
          {manga.title}
        </h3>
        <p className="mt-0.5 truncate font-meta text-xs text-muted-foreground">
          {manga.author} ·{" "}
          {manga.genres
            .slice(0, 2)
            .map((g) => g.name)
            .join(", ")}
        </p>
      </div>
      <div className="hidden text-right sm:block">
        <p className="font-meta text-xs text-foreground">
          {progress
            ? `Ch. ${progress.chapterNumber}`
            : latest
              ? `Ch. ${latest.chapterNumber}`
              : "—"}
        </p>
        <p className="font-meta text-[11px] text-muted-foreground">
          {formatDate(
            progress?.updatedAt ?? latest?.publishedAt ?? item.bookmarkedAt,
          )}
        </p>
      </div>
    </Link>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-2 font-meta text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="font-meta text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <div className="[&_input]:border-black/10 [&_input]:bg-neutral-50 [&_input]:text-foreground dark:[&_input]:border-white/10 dark:[&_input]:bg-white/5 [&_select]:border-black/10 [&_select]:bg-neutral-50 [&_select]:text-foreground dark:[&_select]:border-white/10 dark:[&_select]:bg-white/5 [&_textarea]:border-black/10 [&_textarea]:bg-neutral-50 [&_textarea]:text-foreground dark:[&_textarea]:border-white/10 dark:[&_textarea]:bg-white/5">
        {children}
      </div>
    </label>
  );
}

function LibraryProfileEditor() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [usernameHint, setUsernameHint] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username ?? "");
    setDisplayName(user.displayName ?? "");
    setEmail(user.email);
  }, [user]);

  async function onUsernameBlur() {
    if (!username.trim() || username === user?.username) {
      setUsernameHint(null);
      return;
    }
    const result = await checkUsernameAvailability({
      data: { username },
    });
    setUsernameHint(
      result.available
        ? "Username is available."
        : (result.reason ?? "That username is taken."),
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !displayName.trim() || pending) return;

    setPending(true);
    setError(null);
    setSaved(false);

    try {
      const result = await updateCurrentUserProfile({
        data: {
          username,
          displayName,
        },
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setUsername(result.user.username ?? "");
      setDisplayName(result.user.displayName ?? "");
      setEmail(result.user.email);
      setSaved(true);
      await queryClient.invalidateQueries();
      invalidateRouteAccessCache();
      await router.invalidate();
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError("Could not save your profile. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const label = displayName || username || "Reader";

  return (
    <section className="mt-6 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#262626] p-5 sm:p-7">
      <div className="flex items-center gap-5">
        <div
          aria-hidden
          className="grid h-20 w-20 shrink-0 place-items-center rounded-full text-2xl font-semibold text-primary-foreground"
          style={{
            background:
              "linear-gradient(135deg, var(--primary), var(--accent))",
          }}
        >
          {([...label][0] || "?").toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="text-lg font-semibold">{label}</p>
          <p className="mt-0.5 truncate font-meta text-xs text-muted-foreground">
            {username ? `@${username}` : email || "you@example.com"}
          </p>
          <button
            type="button"
            className="mt-2 rounded-md border border-black/10 bg-neutral-50 dark:border-white/10 dark:bg-white/5 px-3 py-1 font-meta text-xs text-foreground transition hover:border-secondary/40 hover:text-secondary"
          >
            Change avatar
          </button>
        </div>
      </div>

      <form className="mt-8 grid gap-5 sm:grid-cols-2" onSubmit={onSubmit}>
        <Field label="Username">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onBlur={() => {
              void onUsernameBlur();
            }}
            className="input-base"
            placeholder="reader_01"
            autoComplete="username"
            required
          />
          {usernameHint ? (
            <p className="mt-1 font-meta text-[11px] text-muted-foreground">
              {usernameHint}
            </p>
          ) : null}
        </Field>
        <Field label="Display name">
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="input-base"
            placeholder="Your name"
            maxLength={50}
            required
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Email">
            <input
              value={email}
              type="email"
              className="input-base"
              placeholder="you@example.com"
              disabled
              readOnly
            />
          </Field>
          <p className="mt-1 font-meta text-[11px] text-muted-foreground">
            Email stays private in your account settings.
          </p>
        </div>

        <div className="sm:col-span-2 flex items-center justify-between gap-3 pt-2">
          <p className="font-meta text-xs text-muted-foreground">
            {error
              ? error
              : saved
                ? "Saved."
                : "Updates apply to your signed-in account."}
          </p>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
          >
            <Save className="h-4 w-4" strokeWidth={1.5} />
            {pending ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>

      <style>{`
        .input-base {
          height: 2.5rem;
          width: 100%;
          border-radius: 0.375rem;
          border: 1px solid var(--border);
          background: var(--surface, transparent);
          padding-left: 0.75rem;
          padding-right: 0.75rem;
          font-size: 0.875rem;
          color: inherit;
        }
        .input-base:focus {
          outline: none;
          border-color: var(--ring);
          box-shadow: 0 0 0 2px color-mix(in oklab, var(--ring) 25%, transparent);
        }
        .input-base:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }
      `}</style>
    </section>
  );
}
