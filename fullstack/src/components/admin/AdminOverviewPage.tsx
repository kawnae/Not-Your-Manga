import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BadgeCheck,
  BookOpen,
  Clock,
  FileCheck2,
  FilePen,
  Library,
  MessageSquare,
  ScrollText,
  Upload,
} from "lucide-react";

import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminMetricCard } from "@/components/admin/AdminMetricCard";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { Button } from "@/components/ui/button";
import { getAdminOverview } from "@/features/admin/catalogue/catalogue.functions";
import { adminCatalogueQueryKeys } from "@/features/admin/catalogue/catalogue.query-keys";
import type {
  AdminMangaListItem,
  AdminOverviewMetrics,
} from "@/features/admin/catalogue/catalogue.types";
import { ADMIN_CATALOGUE_NOTICE } from "@/lib/admin/fixtures";

const publicationTone = {
  published: "success",
  draft: "neutral",
  archived: "danger",
} as const;

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatDistanceToNow(date, { addSuffix: true });
}

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

export function AdminOverviewPage() {
  const overviewQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.overview(),
    queryFn: async () => {
      const result = await getAdminOverview();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Overview"
        description="Operational snapshot of catalogue health, uploads, and moderation."
        actions={
          <>
            <Button asChild className="min-h-11">
              <Link to="/admin/manga">Add manga</Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link to="/admin/chapters">Create chapter</Link>
            </Button>
          </>
        }
      />

      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_CATALOGUE_NOTICE}
      </p>

      {overviewQuery.isPending ? (
        <AdminLoadingSkeleton rows={4} />
      ) : overviewQuery.isError ? (
        <AdminErrorState
          description={
            errorMessage(overviewQuery.error) ??
            "Could not load overview metrics. Try again."
          }
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : (
        <OverviewContent metrics={overviewQuery.data} />
      )}
    </div>
  );
}

function OverviewContent({ metrics }: { metrics: AdminOverviewMetrics }) {
  return (
    <>
      <section
        aria-label="Key metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        <AdminMetricCard
          label="Total manga"
          value={metrics.totalManga.toLocaleString()}
          context="Across all publication statuses"
          icon={Library}
        />
        <AdminMetricCard
          label="Published manga"
          value={metrics.publishedManga.toLocaleString()}
          context="Visible on the public site"
          icon={BadgeCheck}
        />
        <AdminMetricCard
          label="Draft manga"
          value={metrics.draftManga.toLocaleString()}
          context="Not yet published"
          icon={FilePen}
        />
        <AdminMetricCard
          label="Published chapters"
          value={metrics.publishedChapters.toLocaleString()}
          context="Readable by everyone"
          icon={FileCheck2}
        />
        <AdminMetricCard
          label="Draft chapters"
          value={metrics.draftChapters.toLocaleString()}
          context="Awaiting publication"
          icon={Clock}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="recent-activity-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2
              id="recent-activity-heading"
              className="font-display text-base font-semibold"
            >
              Recent activity
            </h2>
          </div>
          <DeferredSectionBody
            icon={ScrollText}
            message="Administrative audit activity will be connected in a later task."
          />
        </section>

        <section
          aria-labelledby="upload-status-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2
              id="upload-status-heading"
              className="font-display text-base font-semibold"
            >
              Upload status
            </h2>
          </div>
          <DeferredSectionBody
            icon={Upload}
            message="Uploads are not connected yet."
          />
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="moderation-queue-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2
              id="moderation-queue-heading"
              className="font-display text-base font-semibold"
            >
              Moderation queue
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/comments">Review all</Link>
            </Button>
          </div>
          <DeferredSectionBody
            icon={MessageSquare}
            message="Moderation data will be connected in a later task."
          />
        </section>

        <section
          aria-labelledby="recent-manga-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2
              id="recent-manga-heading"
              className="font-display text-base font-semibold"
            >
              Recently updated manga
            </h2>
          </div>
          {metrics.recentManga.length === 0 ? (
            <DeferredSectionBody
              icon={BookOpen}
              message="No manga yet. Add your first title to get started."
            />
          ) : (
            <ul className="divide-y divide-border">
              {metrics.recentManga.map((manga) => (
                <RecentMangaRow key={manga.id} manga={manga} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function RecentMangaRow({ manga }: { manga: AdminMangaListItem }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="grid h-14 w-10 shrink-0 place-items-center rounded bg-surface text-muted-foreground">
        <BookOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {manga.title}
        </p>
        <p className="font-meta text-xs text-muted-foreground">
          {manga.latestChapterLabel}
        </p>
        <p className="mt-1 font-meta text-xs capitalize text-muted-foreground">
          {manga.seriesStatus}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <AdminStatusBadge
          label={manga.publicationStatus}
          tone={publicationTone[manga.publicationStatus]}
        />
        <p className="mt-1 font-meta text-xs text-muted-foreground">
          {formatUpdatedAt(manga.updatedAt)}
        </p>
      </div>
    </li>
  );
}

function DeferredSectionBody({
  icon: Icon,
  message,
}: {
  icon: typeof BookOpen;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <Icon
        className="h-5 w-5 text-muted-foreground"
        strokeWidth={1.5}
        aria-hidden
      />
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
    </div>
  );
}
