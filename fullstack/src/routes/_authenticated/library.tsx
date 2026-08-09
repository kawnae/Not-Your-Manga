import { useMemo } from "react";
import {
  createFileRoute,
  Link,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import {
  History,
  LayoutDashboard,
  LibraryBig,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";

import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { CommunityStatusBanner } from "@/components/community/CommunityStatusBanner";
import { LibraryActivityMeta } from "@/components/library/LibraryActivityMeta";
import { LibraryCommentsTab } from "@/components/library/LibraryCommentsTab";
import { LibraryHistoryTab } from "@/components/library/LibraryHistoryTab";
import { LibraryListTab } from "@/components/library/LibraryListTab";
import { LibraryProfileHeader } from "@/components/library/LibraryProfileHeader";
import { LibraryStatusBreakdown } from "@/components/library/LibraryStatusBreakdown";
import { LibraryTypeBreakdown } from "@/components/library/LibraryTypeBreakdown";
import { OrbitalLoader } from "@/components/ui/orbital-loader";
import {
  getOwnLibraryActivity,
  listOwnLibrary,
} from "@/features/tracker/tracker.functions";
import { listOwnComments } from "@/features/community/comment.functions";
import type { OwnLibraryCommentListResult } from "@/features/community/comment.types";
import {
  deriveLibraryHistory,
  deriveLibraryProfileStats,
  parseLibraryTab,
  type LibraryTab,
} from "@/features/library/library-profile";
import type { LibraryActivity } from "@/features/tracker/tracker.types";
import { useAuth } from "@/lib/auth";
import { NOINDEX_ROBOTS, toAbsolutePublicUrl } from "@/lib/seo/public-url";
import { requireUser } from "@/lib/auth.functions";
import { cn } from "@/lib/utils";

const EMPTY_COMMENTS: OwnLibraryCommentListResult = { items: [], total: 0 };
const EMPTY_ACTIVITY: LibraryActivity = {
  chaptersReadLifetime: 0,
  ratingsCount: 0,
  memberSince: null,
};

export const Route = createFileRoute("/_authenticated/library")({
  ssr: true,
  // Tab search must not re-run the loader — tab switches are optimistic via URL.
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

    const [libraryResult, activityResult, commentsResult] =
      await Promise.allSettled([
        listOwnLibrary(),
        getOwnLibraryActivity(),
        listOwnComments(),
      ]);

    const trackerAvailable =
      libraryResult.status === "fulfilled" &&
      activityResult.status === "fulfilled";
    const comments =
      commentsResult.status === "fulfilled" && commentsResult.value.ok
        ? commentsResult.value.data
        : EMPTY_COMMENTS;

    return {
      user: userResult.user,
      library: libraryResult.status === "fulfilled" ? libraryResult.value : [],
      activity:
        activityResult.status === "fulfilled"
          ? activityResult.value
          : EMPTY_ACTIVITY,
      comments,
      trackerAvailable,
    };
  },
  validateSearch: (search: Record<string, unknown>): { tab?: LibraryTab } => {
    if (search.tab === undefined || search.tab === null || search.tab === "") {
      return { tab: undefined };
    }
    return { tab: parseLibraryTab(search.tab) };
  },
  head: ({ match }) => {
    const tab = parseLibraryTab(match.search.tab);
    const title =
      tab === "summary"
        ? "Library overview — NotYourManga"
        : tab === "history"
          ? "Reading history — NotYourManga"
          : tab === "comments"
            ? "Your comments — NotYourManga"
            : "My Library — NotYourManga";
    return {
      meta: [
        { title },
        {
          name: "description",
          content:
            "Your personal manga library. Track what you're reading, what you've completed, and what's on your list.",
        },
        { property: "og:title", content: title },
        { name: "robots", content: NOINDEX_ROBOTS },
      ],
      links: [{ rel: "canonical", href: toAbsolutePublicUrl("/library") }],
    };
  },
  component: LibraryPage,
});

function LibraryPage() {
  const loaderData = Route.useLoaderData();
  const {
    activity,
    library,
    user: loaderUser,
    comments,
    trackerAvailable,
  } = loaderData;
  const { user: authUser } = useAuth();
  const user = authUser ?? loaderUser;
  const { tab: searchTab } = Route.useSearch();
  const tab = parseLibraryTab(searchTab);
  const isTabLoading = useRouterState({
    select: (state) =>
      state.isLoading &&
      state.location.pathname === "/library" &&
      state.resolvedLocation?.pathname === "/library",
  });
  const stats = useMemo(
    () => deriveLibraryProfileStats(library, comments.total),
    [library, comments.total],
  );
  const history = useMemo(() => deriveLibraryHistory(library), [library]);

  const tabs: ReadonlyArray<{
    key: LibraryTab;
    label: string;
    Icon: LucideIcon;
  }> = [
    { key: "summary", label: "Overview", Icon: LayoutDashboard },
    { key: "list", label: `List ${stats.totals.titles}`, Icon: LibraryBig },
    { key: "history", label: "History", Icon: History },
    {
      key: "comments",
      label: `Comments ${stats.totals.comments}`,
      Icon: MessageSquareText,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <div className="library-monochrome flex flex-1 flex-col">
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
          <CommunityStatusBanner />
          {!trackerAvailable ? (
            <p
              role="status"
              className="border-y border-border py-3 text-sm text-muted-foreground"
            >
              Your tracking data is temporarily unavailable. Please try again
              later.
            </p>
          ) : null}
        </div>

        <LibraryProfileHeader user={user} stats={stats} />

        <div className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 sm:px-6 lg:px-8">
          <nav
            className="grid grid-cols-4 border-b border-border"
            aria-label="Library sections"
          >
            {tabs.map(({ key, label, Icon }) => (
              <Link
                key={key}
                to="/library"
                search={{ tab: key }}
                replace
                aria-current={tab === key ? "page" : undefined}
                data-active={tab === key ? "true" : undefined}
                className={cn(
                  "nym-info-nav-link group relative flex min-h-12 min-w-0 items-center justify-center overflow-hidden px-1 py-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 focus-visible:ring-inset dark:focus-visible:ring-neutral-500 sm:px-3 sm:text-sm",
                  tab === key
                    ? "font-bold text-foreground"
                    : "text-muted-foreground hover:font-bold hover:text-foreground",
                )}
              >
                <span
                  aria-hidden
                  className="nym-info-nav-link__underline absolute inset-x-0 bottom-0 h-0.5 bg-primary"
                />
                <span
                  aria-hidden
                  className="nym-info-nav-link__icon relative z-10"
                >
                  <Icon
                    className="nym-info-nav-link__icon-glyph"
                    strokeWidth={1.75}
                  />
                </span>
                <span className="relative z-10 truncate">{label}</span>
              </Link>
            ))}
          </nav>

          <div className="pt-8" aria-busy={isTabLoading || undefined}>
            {isTabLoading ? (
              <div className="grid min-h-80 place-items-center">
                <OrbitalLoader />
              </div>
            ) : tab === "summary" ? (
              <div className="grid items-stretch md:grid-cols-2 xl:grid-cols-3">
                <div className="md:border-r md:border-border">
                  <LibraryStatusBreakdown stats={stats} />
                </div>
                <div className="border-t border-border md:border-t-0 xl:border-r">
                  <LibraryTypeBreakdown stats={stats} />
                </div>
                <div className="border-t border-border md:col-span-2 xl:col-span-1 xl:border-t-0">
                  <LibraryActivityMeta activity={activity} stats={stats} />
                </div>
              </div>
            ) : null}

            {!isTabLoading && tab === "list" ? (
              <LibraryListTab items={library} />
            ) : null}

            {!isTabLoading && tab === "history" ? (
              <LibraryHistoryTab entries={history} />
            ) : null}

            {!isTabLoading && tab === "comments" ? (
              <LibraryCommentsTab
                comments={comments.items}
                total={comments.total}
              />
            ) : null}
          </div>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}
