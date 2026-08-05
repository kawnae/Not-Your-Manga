import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BadgeCheck,
  BookOpen,
  Clock,
  FileCheck2,
  FilePen,
  ImageIcon,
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
import { getOpenReportCount } from "@/features/community/moderation.functions";
import { moderationQueryKeys } from "@/features/community/comment.query-keys";
import { getMediaOverviewMetrics } from "@/features/media/media.functions";
import { mediaQueryKeys } from "@/features/media/media.query-keys";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";
import type {
  MediaOverviewMetrics,
  UploadStatus,
} from "@/features/media/media.types";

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

function uploadStatusTone(status: UploadStatus) {
  if (status === "ready") return "success" as const;
  if (status === "failed") return "danger" as const;
  return "neutral" as const;
}

export function AdminOverviewPage() {
  const overviewQuery = useQuery({
    queryKey: adminCatalogueQueryKeys.overview(),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getAdminOverview();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const mediaQuery = useQuery({
    queryKey: mediaQueryKeys.overview,
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getMediaOverviewMetrics();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const openReportsQuery = useQuery({
    queryKey: moderationQueryKeys.openReportCount(),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getOpenReportCount();
      if (!result.ok) throw new Error(result.error.message);
      return result.data.count;
    },
  });

  const loading =
    overviewQuery.isPending ||
    mediaQuery.isPending ||
    openReportsQuery.isPending;
  const error =
    overviewQuery.error ?? mediaQuery.error ?? openReportsQuery.error;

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

      {loading ? (
        <AdminLoadingSkeleton rows={4} />
      ) : error ? (
        <AdminErrorState
          description={
            errorMessage(error) ?? "Could not load overview metrics. Try again."
          }
          onRetry={() => {
            void overviewQuery.refetch();
            void mediaQuery.refetch();
            void openReportsQuery.refetch();
          }}
        />
      ) : overviewQuery.data && mediaQuery.data ? (
        <OverviewContent
          metrics={overviewQuery.data}
          media={mediaQuery.data}
          openReportCount={openReportsQuery.data ?? 0}
        />
      ) : (
        <AdminLoadingSkeleton rows={4} />
      )}
    </div>
  );
}

function OverviewContent({
  metrics,
  media,
  openReportCount,
}: {
  metrics: AdminOverviewMetrics;
  media: MediaOverviewMetrics;
  openReportCount: number;
}) {
  return (
    <>
      <section
        aria-label="Catalogue metrics"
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

      <section
        aria-label="Media metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        <AdminMetricCard
          label="Ready covers"
          value={media.readyCovers.toLocaleString()}
          context="Finalized cover assets"
          icon={ImageIcon}
        />
        <AdminMetricCard
          label="Pending uploads"
          value={media.pendingUploads.toLocaleString()}
          context="Covers or pages awaiting finalization"
          icon={Upload}
        />
        <AdminMetricCard
          label="Failed uploads"
          value={media.failedUploads.toLocaleString()}
          context="Needs retry or cleanup"
          icon={Upload}
        />
        <AdminMetricCard
          label="Chapters with pages"
          value={media.chaptersWithPages.toLocaleString()}
          context="At least one page record"
          icon={FileCheck2}
        />
        <AdminMetricCard
          label="Chapters without pages"
          value={media.chaptersWithoutPages.toLocaleString()}
          context="Missing page assets"
          icon={FilePen}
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
              className="text-base font-semibold"
            >
              Recent activity
            </h2>
          </div>
          <DeferredSectionBody
            icon={ScrollText}
            message="View recent moderation actions on the Users page."
          />
        </section>

        <section
          aria-labelledby="upload-status-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 id="upload-status-heading" className="text-base font-semibold">
              Recent media uploads
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/uploads">Open uploads</Link>
            </Button>
          </div>
          {media.recentUploads.length === 0 ? (
            <DeferredSectionBody
              icon={Upload}
              message="No uploads yet. Add covers or chapter pages from Uploads."
            />
          ) : (
            <ul className="divide-y divide-border">
              {media.recentUploads.map((upload) => (
                <li
                  key={`${upload.kind}-${upload.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {upload.label}
                    </p>
                    <p className="font-meta text-xs text-muted-foreground">
                      {upload.kind === "cover" ? "Cover" : "Page"} ·{" "}
                      {formatUpdatedAt(upload.createdAt)}
                    </p>
                  </div>
                  <AdminStatusBadge
                    label={upload.status}
                    tone={uploadStatusTone(upload.status)}
                  />
                </li>
              ))}
            </ul>
          )}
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
              className="text-base font-semibold"
            >
              Moderation queue
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/comments">Open comments</Link>
            </Button>
          </div>
          <DeferredSectionBody
            icon={MessageSquare}
            message={
              openReportCount > 0
                ? `${openReportCount.toLocaleString()} open report${openReportCount === 1 ? "" : "s"} waiting in the comments queue.`
                : "No open comment reports right now. Open comments to browse recent activity."
            }
          />
        </section>

        <section
          aria-labelledby="recent-manga-heading"
          className="rounded-lg border border-border bg-card"
        >
          <div className="border-b border-border px-4 py-3">
            <h2 id="recent-manga-heading" className="text-base font-semibold">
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
      {manga.activeCoverId ? (
        <img
          src={`/media/covers/${manga.activeCoverId}?preview=1`}
          alt=""
          className="h-14 w-10 shrink-0 rounded object-cover bg-surface"
        />
      ) : (
        <span className="grid h-14 w-10 shrink-0 place-items-center rounded bg-surface text-muted-foreground">
          <BookOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </span>
      )}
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
