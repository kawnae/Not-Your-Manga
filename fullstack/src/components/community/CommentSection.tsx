import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Flag, MessageSquare, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { CommunityStatusBanner } from "@/components/community/CommunityStatusBanner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createComment,
  deleteOwnComment,
  getOwnCommunityAccess,
  listComments,
  reportComment,
  updateOwnComment,
} from "@/features/community/comment.functions";
import {
  REPORT_DUPLICATE_MESSAGE,
  REPORT_SUCCESS_MESSAGE,
} from "@/features/community/comment.messages";
import { commentQueryKeys } from "@/features/community/comment.query-keys";
import {
  REPORT_REASONS,
  type ReportReason,
} from "@/features/community/comment.schemas";
import type { PublicComment } from "@/features/community/comment.types";
import { useAuth } from "@/lib/auth";

const REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam",
  harassment: "Harassment",
  hate_or_abuse: "Hate or abuse",
  sexual_content: "Sexual content",
  violence_or_threat: "Violence or threat",
  personal_information: "Personal information",
  other: "Other",
};

type CommentSectionProps = {
  mangaId: string;
  collapsible?: boolean;
  title?: string;
};

function authorLabel(comment: PublicComment) {
  return comment.author.username ? `@${comment.author.username}` : "Reader";
}

/** Render plain text only — never HTML. */
function PlainBody({ body }: { body: string }) {
  return (
    <p className="whitespace-pre-wrap break-words text-sm text-foreground">
      {body}
    </p>
  );
}

export function CommentSection({
  mangaId,
  collapsible = false,
  title = "Comments",
}: CommentSectionProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editSpoiler, setEditSpoiler] = useState(false);
  const [reportTarget, setReportTarget] = useState<PublicComment | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [open, setOpen] = useState(!collapsible);

  const listKey = useMemo(() => commentQueryKeys.list({ mangaId }), [mangaId]);

  const accessQuery = useQuery({
    queryKey: commentQueryKeys.access(),
    enabled: Boolean(user),
    queryFn: async () => {
      const result = await getOwnCommunityAccess();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    staleTime: 60_000,
  });

  const commentsQuery = useQuery({
    queryKey: listKey,
    enabled: open,
    queryFn: async () => {
      const result = await listComments({
        data: {
          mangaId,
          limit: 30,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const result = await createComment({
        data: {
          body: draft,
          isSpoiler,
          mangaId,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      setDraft("");
      setIsSpoiler(false);
      await queryClient.invalidateQueries({ queryKey: listKey });
      toast.success("Comment posted");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!editingId) throw new Error("Nothing to edit.");
      const result = await updateOwnComment({
        data: {
          commentId: editingId,
          body: editDraft,
          isSpoiler: editSpoiler,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      setEditingId(null);
      await queryClient.invalidateQueries({ queryKey: listKey });
      toast.success("Comment updated");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const result = await deleteOwnComment({ data: { commentId } });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: listKey });
      toast.success("Comment deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const reportMutation = useMutation({
    mutationFn: async () => {
      if (!reportTarget) throw new Error("Nothing to report.");
      if (reportTarget.hasOpenReport) {
        throw new Error(REPORT_DUPLICATE_MESSAGE);
      }
      const result = await reportComment({
        data: {
          commentId: reportTarget.id,
          reason: reportReason,
          details: reportDetails.trim() || null,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async () => {
      setReportTarget(null);
      setReportDetails("");
      await queryClient.invalidateQueries({ queryKey: listKey });
      toast.success(REPORT_SUCCESS_MESSAGE);
    },
    onError: (error: Error) => {
      if (error.message === REPORT_DUPLICATE_MESSAGE) {
        setReportTarget(null);
        setReportDetails("");
        void queryClient.invalidateQueries({ queryKey: listKey });
      }
      toast.error(error.message);
    },
  });

  const communityActive = accessQuery.data?.isCommunityActive ?? true;
  const items = commentsQuery.data?.items ?? [];

  const body = (
    <div className="space-y-5">
      {user ? <CommunityStatusBanner /> : null}

      {!user ? (
        <p className="rounded-md border border-dashed border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          <Link
            to="/sign-in"
            search={{
              redirect:
                typeof window !== "undefined"
                  ? `${window.location.pathname}${window.location.search}`
                  : undefined,
              error: undefined,
              message: undefined,
            }}
            className="font-medium text-foreground underline underline-offset-2"
          >
            Sign in
          </Link>{" "}
          to join the discussion.
        </p>
      ) : communityActive ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            createMutation.mutate();
          }}
        >
          <Label htmlFor="comment-draft" className="sr-only">
            Write a comment
          </Label>
          <Textarea
            id="comment-draft"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Share your thoughts (plain text, max 2000 characters)"
            maxLength={2000}
            rows={3}
            className="min-h-24"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={isSpoiler}
                onChange={(event) => setIsSpoiler(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              Mark as spoiler
            </label>
            <Button
              type="submit"
              disabled={createMutation.isPending || draft.trim().length === 0}
              className="min-h-11"
            >
              {createMutation.isPending ? "Posting…" : "Post comment"}
            </Button>
          </div>
        </form>
      ) : null}

      {commentsQuery.isPending ? (
        <p className="text-sm text-muted-foreground">Loading comments…</p>
      ) : commentsQuery.isError ? (
        <p className="text-sm text-muted-foreground">
          Comments are unavailable right now.
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No comments yet. Be the first to write one.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {items.map((comment) => (
            <li key={comment.id} className="space-y-3 px-4 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-foreground">
                  {authorLabel(comment)}
                  {comment.isSpoiler ? (
                    <span className="ml-2 font-meta text-[10px] uppercase tracking-wider text-muted-foreground">
                      Spoiler
                    </span>
                  ) : null}
                </p>
                <p className="font-meta text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(comment.createdAt), {
                    addSuffix: true,
                  })}
                  {comment.editedAt ? " · edited" : ""}
                </p>
              </div>

              {editingId === comment.id ? (
                <div className="space-y-3">
                  <Textarea
                    value={editDraft}
                    onChange={(event) => setEditDraft(event.target.value)}
                    maxLength={2000}
                    rows={3}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={editMutation.isPending}
                      onClick={() => editMutation.mutate()}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {comment.legacyChapterNumber != null ? (
                    <p className="mb-2 font-meta text-xs text-muted-foreground">
                      Originally posted on Ch. {comment.legacyChapterNumber}
                      {comment.legacyChapterTitle
                        ? ` · ${comment.legacyChapterTitle}`
                        : ""}
                    </p>
                  ) : null}
                  <PlainBody body={comment.body} />
                </>
              )}

              <div className="flex flex-wrap gap-2">
                {comment.isOwn ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={!communityActive}
                      onClick={() => {
                        setEditingId(comment.id);
                        setEditDraft(comment.body);
                        setEditSpoiler(comment.isSpoiler);
                      }}
                    >
                      <Pencil
                        className="mr-1.5 h-3.5 w-3.5"
                        strokeWidth={1.75}
                      />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={!communityActive || deleteMutation.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Delete this comment? It will no longer appear publicly.",
                          )
                        ) {
                          deleteMutation.mutate(comment.id);
                        }
                      }}
                    >
                      <Trash2
                        className="mr-1.5 h-3.5 w-3.5"
                        strokeWidth={1.75}
                      />
                      Delete
                    </Button>
                  </>
                ) : user && communityActive ? (
                  comment.hasOpenReport ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled
                      aria-label="You have already reported this comment"
                    >
                      <Flag className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} />
                      Reported
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setReportTarget(comment);
                        setReportReason("spam");
                        setReportDetails("");
                      }}
                    >
                      <Flag className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} />
                      Report
                    </Button>
                  )
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={reportTarget != null && !reportTarget.hasOpenReport}
        onOpenChange={(next) => {
          if (!next) setReportTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report comment</DialogTitle>
            <DialogDescription>
              Reports are reviewed by moderators. Do not include sensitive
              personal data in details.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Reason</Label>
              <Select
                value={reportReason}
                onValueChange={(value) =>
                  setReportReason(value as ReportReason)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {REASON_LABELS[reason]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-details">Details (optional)</Label>
              <Textarea
                id="report-details"
                value={reportDetails}
                onChange={(event) => setReportDetails(event.target.value)}
                maxLength={2000}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReportTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
            >
              {reportMutation.isPending ? "Submitting…" : "Submit report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (!collapsible) {
    return (
      <section aria-labelledby="comments-heading" className="space-y-4">
        <h2
          id="comments-heading"
          className="text-lg font-semibold text-foreground"
        >
          {title}
        </h2>
        {body}
      </section>
    );
  }

  return (
    <section className="border-t border-border pt-6">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
          <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          {title}
        </span>
        <span className="font-meta text-xs text-muted-foreground">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      {open ? <div className="mt-4">{body}</div> : null}
    </section>
  );
}
