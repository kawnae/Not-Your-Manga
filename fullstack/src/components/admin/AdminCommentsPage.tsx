import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Flag, Search } from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  adminModerateComment,
  adminResolveCommentReport,
  getOpenReportCount,
  listAdminModerationComments,
  listAdminReports,
} from "@/features/community/moderation.functions";
import { moderationQueryKeys } from "@/features/community/comment.query-keys";
import {
  moderateCommentSuccessMessage,
  resolveReportSuccessMessage,
} from "@/features/community/moderation.messages";
import {
  COMMENT_STATUSES,
  REPORT_REASONS,
  REPORT_STATUSES,
  type CommentStatus,
  type ReportReason,
  type ReportStatus,
} from "@/features/community/comment.schemas";
import {
  RESOLUTION_CODES,
  type ResolutionCode,
} from "@/features/community/moderation.schemas";
import type {
  AdminCommentListItem,
  AdminReportListItem,
} from "@/features/community/moderation.types";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";

const PAGE_SIZE = 20;

const statusTone = {
  open: "warning",
  reviewing: "warning",
  actioned: "success",
  dismissed: "neutral",
  visible: "success",
  hidden: "warning",
  deleted_by_user: "neutral",
  removed_by_moderator: "danger",
} as const;

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

export function AdminCommentsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"reports" | "comments">("reports");
  const [reportStatus, setReportStatus] = useState<ReportStatus | "all">(
    "open",
  );
  const [reportReason, setReportReason] = useState<ReportReason | "all">("all");
  const [commentStatus, setCommentStatus] = useState<CommentStatus | "all">(
    "all",
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [resolveTarget, setResolveTarget] =
    useState<AdminReportListItem | null>(null);
  const [moderateTarget, setModerateTarget] =
    useState<AdminCommentListItem | null>(null);
  const [internalNote, setInternalNote] = useState("");
  const [resolutionCode, setResolutionCode] =
    useState<ResolutionCode>("content_hidden");
  const [resolveAction, setResolveAction] = useState<
    "start_review" | "dismiss" | "resolve"
  >("resolve");
  const [commentAction, setCommentAction] = useState<
    "hide" | "remove" | "none"
  >("hide");
  const [moderateAction, setModerateAction] = useState<
    "hide" | "restore" | "remove"
  >("hide");

  const reportFilters = useMemo(
    () => ({
      status: reportStatus === "all" ? null : reportStatus,
      reason: reportReason === "all" ? null : reportReason,
      search: search.trim() || null,
      page,
      pageSize: PAGE_SIZE,
    }),
    [reportStatus, reportReason, search, page],
  );

  const commentFilters = useMemo(
    () => ({
      status: commentStatus === "all" ? null : commentStatus,
      search: search.trim() || null,
      page,
      pageSize: PAGE_SIZE,
    }),
    [commentStatus, search, page],
  );

  const openCountQuery = useQuery({
    queryKey: moderationQueryKeys.openReportCount(),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getOpenReportCount();
      if (!result.ok) throw new Error(result.error.message);
      return result.data.count;
    },
  });

  const reportsQuery = useQuery({
    queryKey: moderationQueryKeys.reports(reportFilters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    enabled: tab === "reports",
    queryFn: async () => {
      const result = await listAdminReports({ data: reportFilters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const commentsQuery = useQuery({
    queryKey: moderationQueryKeys.comments(commentFilters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    enabled: tab === "comments",
    queryFn: async () => {
      const result = await listAdminModerationComments({
        data: commentFilters,
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
  };

  const resolveMutation = useMutation({
    mutationFn: async () => {
      if (!resolveTarget) throw new Error("No report selected.");
      const result = await adminResolveCommentReport({
        data: {
          reportId: resolveTarget.id,
          action: resolveAction,
          resolutionCode: resolveAction === "resolve" ? resolutionCode : null,
          internalNote,
          commentAction:
            resolveAction === "resolve" && commentAction !== "none"
              ? commentAction
              : null,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async (data) => {
      setResolveTarget(null);
      setInternalNote("");
      toast.success(
        resolveReportSuccessMessage(resolveAction, data.relatedReportsActioned),
      );
      await invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const moderateMutation = useMutation({
    mutationFn: async () => {
      if (!moderateTarget) throw new Error("No comment selected.");
      const result = await adminModerateComment({
        data: {
          commentId: moderateTarget.id,
          action: moderateAction,
          reasonCode: null,
          internalNote,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async (data) => {
      setModerateTarget(null);
      setInternalNote("");
      toast.success(moderateCommentSuccessMessage(data.relatedReportsActioned));
      await invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const loading =
    tab === "reports" ? reportsQuery.isPending : commentsQuery.isPending;
  const error = tab === "reports" ? reportsQuery.error : commentsQuery.error;
  const totalPages =
    tab === "reports"
      ? Math.max(1, Math.ceil((reportsQuery.data?.total ?? 0) / PAGE_SIZE))
      : Math.max(1, Math.ceil((commentsQuery.data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Comments"
        description="Review reported comments and apply moderation actions."
        actions={
          <div className="rounded-md border border-border bg-card px-3 py-2 font-meta text-xs uppercase tracking-wider text-muted-foreground">
            Open queue:{" "}
            <span className="text-foreground">
              {(openCountQuery.data ?? 0).toLocaleString()}
            </span>
          </div>
        }
      />

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as "reports" | "comments");
          setPage(1);
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            <TabsTrigger value="comments">All comments</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.5}
              />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search body or username"
                className="pl-9"
              />
            </div>
            {tab === "reports" ? (
              <>
                <Select
                  value={reportStatus}
                  onValueChange={(value) => {
                    setReportStatus(value as ReportStatus | "all");
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {REPORT_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={reportReason}
                  onValueChange={(value) => {
                    setReportReason(value as ReportReason | "all");
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Reason" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All reasons</SelectItem>
                    {REPORT_REASONS.map((reason) => (
                      <SelectItem key={reason} value={reason}>
                        {reason}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ) : (
              <Select
                value={commentStatus}
                onValueChange={(value) => {
                  setCommentStatus(value as CommentStatus | "all");
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {COMMENT_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        <TabsContent value="reports" className="mt-4 space-y-4">
          {loading ? (
            <AdminLoadingSkeleton rows={6} />
          ) : error ? (
            <AdminErrorState
              description={errorMessage(error) ?? "Could not load reports."}
              onRetry={() => void reportsQuery.refetch()}
            />
          ) : (reportsQuery.data?.items.length ?? 0) === 0 ? (
            <AdminEmptyState
              icon={Flag}
              title="No reports in this view"
              description="Open reports will appear here for review."
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {reportsQuery.data?.items.map((report) => (
                <li
                  key={report.id}
                  className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminStatusBadge
                        label={report.status}
                        tone={statusTone[report.status]}
                      />
                      <span className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                        {report.reason}
                      </span>
                      <span className="font-meta text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(report.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {report.commentBody}
                    </p>
                    <p className="font-meta text-xs text-muted-foreground">
                      Author{" "}
                      {report.authorUserId ? (
                        <Link
                          to="/admin/users"
                          className="underline underline-offset-2"
                        >
                          @{report.authorUsername ?? "user"}
                        </Link>
                      ) : (
                        "unknown"
                      )}{" "}
                      · reported by @{report.reporterUsername ?? "user"} ·
                      comment {report.commentStatus}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setResolveTarget(report);
                        setResolveAction("start_review");
                        setInternalNote("Started review");
                      }}
                    >
                      Start review
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setResolveTarget(report);
                        setResolveAction("resolve");
                        setResolutionCode("content_hidden");
                        setCommentAction("hide");
                        setInternalNote("");
                      }}
                    >
                      Resolve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setResolveTarget(report);
                        setResolveAction("dismiss");
                        setInternalNote("");
                      }}
                    >
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="comments" className="mt-4 space-y-4">
          {loading ? (
            <AdminLoadingSkeleton rows={6} />
          ) : error ? (
            <AdminErrorState
              description={errorMessage(error) ?? "Could not load comments."}
              onRetry={() => void commentsQuery.refetch()}
            />
          ) : (commentsQuery.data?.items.length ?? 0) === 0 ? (
            <AdminEmptyState
              icon={Flag}
              title="No comments in this view"
              description="Comments matching these filters will appear here."
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {commentsQuery.data?.items.map((comment) => (
                <li
                  key={comment.id}
                  className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminStatusBadge
                        label={comment.status}
                        tone={statusTone[comment.status]}
                      />
                      <span className="font-meta text-xs text-muted-foreground">
                        {comment.openReportCount} open / {comment.reportCount}{" "}
                        reports
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                      {comment.body}
                    </p>
                    <p className="font-meta text-xs text-muted-foreground">
                      @{comment.authorUsername ?? "user"}
                      {comment.mangaTitle ? ` · ${comment.mangaTitle}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setModerateTarget(comment);
                        setModerateAction("hide");
                        setInternalNote("");
                      }}
                    >
                      Hide
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setModerateTarget(comment);
                        setModerateAction("restore");
                        setInternalNote("");
                      }}
                    >
                      Restore
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setModerateTarget(comment);
                        setModerateAction("remove");
                        setInternalNote("");
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      <div className="flex items-center justify-between gap-3">
        <p className="font-meta text-xs text-muted-foreground">
          Page {page} of {totalPages}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      <Dialog
        open={resolveTarget != null}
        onOpenChange={(next) => {
          if (!next) setResolveTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {resolveAction === "dismiss"
                ? "Dismiss report"
                : resolveAction === "start_review"
                  ? "Start review"
                  : "Resolve report"}
            </DialogTitle>
            <DialogDescription>
              Internal notes are required for the audit log and are never shown
              to reporters.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {resolveAction === "resolve" ? (
              <>
                <div className="space-y-2">
                  <Label>Resolution code</Label>
                  <Select
                    value={resolutionCode}
                    onValueChange={(value) =>
                      setResolutionCode(value as ResolutionCode)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RESOLUTION_CODES.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Comment action</Label>
                  <Select
                    value={commentAction}
                    onValueChange={(value) =>
                      setCommentAction(value as "hide" | "remove" | "none")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Leave as-is</SelectItem>
                      <SelectItem value="hide">Hide</SelectItem>
                      <SelectItem value="remove">Remove</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="resolve-note">Internal note</Label>
              <Textarea
                id="resolve-note"
                value={internalNote}
                onChange={(event) => setInternalNote(event.target.value)}
                minLength={3}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setResolveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                resolveMutation.isPending || internalNote.trim().length < 3
              }
              onClick={() => resolveMutation.mutate()}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={moderateTarget != null}
        onOpenChange={(next) => {
          if (!next) setModerateTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {moderateAction === "hide"
                ? "Hide comment"
                : moderateAction === "restore"
                  ? "Restore comment"
                  : "Remove comment"}
            </DialogTitle>
            <DialogDescription>
              This writes an audit entry. Provide a short internal note.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="moderate-note">Internal note</Label>
            <Textarea
              id="moderate-note"
              value={internalNote}
              onChange={(event) => setInternalNote(event.target.value)}
              minLength={3}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModerateTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                moderateMutation.isPending || internalNote.trim().length < 3
              }
              onClick={() => moderateMutation.mutate()}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
