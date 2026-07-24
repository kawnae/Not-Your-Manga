import { Link } from "@tanstack/react-router";
import { BookOpen, FileText, Flag, Upload, Users } from "lucide-react";

import { AdminMetricCard } from "@/components/admin/AdminMetricCard";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { Button } from "@/components/ui/button";
import {
  ADMIN_FIXTURE_NOTICE,
  adminActivity,
  adminMetrics,
  adminUploadJobs,
  initialAdminComments,
  initialAdminManga,
} from "@/lib/admin/fixtures";

const metricIcons = {
  book: BookOpen,
  file: FileText,
  upload: Upload,
  flag: Flag,
  users: Users,
} as const;

export function AdminOverviewPage() {
  const flagged = initialAdminComments.filter((c) => c.status === "reported");
  const recentManga = initialAdminManga.slice(0, 4);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Overview"
        description="Operational snapshot of catalog health, uploads, and moderation."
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
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <section
        aria-label="Key metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
      >
        {adminMetrics.map((metric) => (
          <AdminMetricCard
            key={metric.id}
            label={metric.label}
            value={metric.value}
            context={metric.context}
            icon={metricIcons[metric.icon]}
          />
        ))}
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
          <ul className="divide-y divide-border">
            {adminActivity.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm text-foreground">
                    <span className="font-medium">{item.actor}</span>{" "}
                    {item.action.toLowerCase()}{" "}
                    <span className="text-muted-foreground">{item.target}</span>
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {item.timestamp}
                  </p>
                </div>
                <AdminStatusBadge
                  label={item.status}
                  tone={item.status === "warning" ? "warning" : "success"}
                />
              </li>
            ))}
          </ul>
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
          <ul className="divide-y divide-border">
            {adminUploadJobs.map((job) => (
              <li key={job.id} className="space-y-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {job.label}
                    </p>
                    <p className="font-meta text-xs text-muted-foreground">
                      {job.mangaTitle}
                      {job.chapterLabel ? ` · ${job.chapterLabel}` : ""} ·{" "}
                      {job.pageCount} pages
                    </p>
                  </div>
                  <AdminStatusBadge
                    label={job.status.replaceAll("_", " ")}
                    tone={
                      job.status === "failed"
                        ? "danger"
                        : job.status === "complete"
                          ? "success"
                          : "neutral"
                    }
                  />
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-surface"
                  aria-hidden
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>
                <p className="font-meta text-xs text-muted-foreground">
                  {job.progress}% · {job.updatedAt}
                  {job.canRetry ? " · Retry available" : ""}
                </p>
              </li>
            ))}
          </ul>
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
          <ul className="divide-y divide-border">
            {flagged.map((comment) => (
              <li key={comment.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-foreground">
                    @{comment.authorUsername}
                  </p>
                  <AdminStatusBadge
                    label={`${comment.reportCount} reports`}
                    tone="warning"
                  />
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {comment.body}
                </p>
                <p className="font-meta text-xs text-muted-foreground">
                  {comment.mangaTitle} · {comment.chapterLabel} ·{" "}
                  {comment.reportReason}
                </p>
              </li>
            ))}
          </ul>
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
          <ul className="divide-y divide-border">
            {recentManga.map((manga) => (
              <li key={manga.id} className="flex items-center gap-3 px-4 py-3">
                <img
                  src={manga.coverUrl}
                  alt=""
                  className="h-14 w-10 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {manga.title}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    {manga.latestChapterLabel}
                  </p>
                </div>
                <div className="text-right">
                  <AdminStatusBadge label={manga.status} />
                  <p className="mt-1 font-meta text-xs text-muted-foreground">
                    {manga.updatedAt}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
