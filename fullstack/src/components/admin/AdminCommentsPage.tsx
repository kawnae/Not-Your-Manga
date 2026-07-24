import { useMemo, useState } from "react";
import { MessageSquare } from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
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
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ADMIN_FIXTURE_NOTICE,
  initialAdminComments,
} from "@/lib/admin/fixtures";
import type { AdminComment, CommentModerationStatus } from "@/lib/admin/types";

export function AdminCommentsPage() {
  const [items, setItems] = useState(initialAdminComments);
  const [tab, setTab] = useState<"reported" | "recent" | "hidden" | "removed">(
    "reported",
  );
  const [active, setActive] = useState<AdminComment | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AdminComment | null>(null);
  const [reason, setReason] = useState("");

  const filtered = useMemo(() => {
    if (tab === "reported") {
      return items.filter((item) => item.status === "reported");
    }
    if (tab === "hidden") {
      return items.filter((item) => item.status === "hidden");
    }
    if (tab === "removed") {
      return items.filter((item) => item.status === "removed");
    }
    return [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [items, tab]);

  function updateStatus(id: string, status: CommentModerationStatus) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item)),
    );
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Comments"
        description="Review reported comments and apply moderation actions in preview."
      />
      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <Tabs
        value={tab}
        onValueChange={(value) =>
          setTab(value as "reported" | "recent" | "hidden" | "removed")
        }
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="reported" className="min-h-11">
            Reported
          </TabsTrigger>
          <TabsTrigger value="recent" className="min-h-11">
            Recent
          </TabsTrigger>
          <TabsTrigger value="hidden" className="min-h-11">
            Hidden
          </TabsTrigger>
          <TabsTrigger value="removed" className="min-h-11">
            Removed
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={MessageSquare}
          title="No comments in this view"
          description="Reported and recent comments will appear here."
        />
      ) : (
        <ul className="space-y-3">
          {filtered.map((comment) => (
            <li
              key={comment.id}
              className="rounded-lg border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-foreground">
                  {comment.authorDisplayName}{" "}
                  <span className="text-muted-foreground">
                    @{comment.authorUsername}
                  </span>
                </p>
                <AdminStatusBadge label={comment.status} />
                {comment.reportCount > 0 ? (
                  <AdminStatusBadge
                    label={`${comment.reportCount} reports`}
                    tone="warning"
                  />
                ) : null}
              </div>
              <p className="mt-2 text-sm text-foreground">{comment.body}</p>
              <p className="mt-2 font-meta text-xs text-muted-foreground">
                {comment.mangaTitle} · {comment.chapterLabel} ·{" "}
                {comment.createdAt}
                {comment.reportReason ? ` · ${comment.reportReason}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setActive(comment)}
                >
                  View context
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => {
                    updateStatus(comment.id, "visible");
                    toast.success("Report dismissed (preview).");
                  }}
                >
                  Dismiss report
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => {
                    updateStatus(comment.id, "hidden");
                    toast.success("Comment hidden (preview).");
                  }}
                >
                  Hide
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11"
                  onClick={() => {
                    setReason("");
                    setRemoveTarget(comment);
                  }}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={Boolean(active)}
        onOpenChange={(open) => !open && setActive(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Comment context</DialogTitle>
            <DialogDescription>
              Evidence is preserved here before destructive actions.
            </DialogDescription>
          </DialogHeader>
          {active ? (
            <div className="space-y-2 text-sm">
              <p>
                <span className="font-medium">Author:</span> @
                {active.authorUsername}
              </p>
              <p>
                <span className="font-medium">Location:</span>{" "}
                {active.mangaTitle} · {active.chapterLabel}
              </p>
              <p>
                <span className="font-medium">Reason:</span>{" "}
                {active.reportReason || "None"}
              </p>
              <blockquote className="rounded-md border border-border bg-surface p-3 text-muted-foreground">
                {active.body}
              </blockquote>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove comment?</DialogTitle>
            <DialogDescription>
              This preview updates fixture status only. Provide an optional
              moderation reason.
            </DialogDescription>
          </DialogHeader>
          {removeTarget ? (
            <blockquote className="rounded-md border border-border bg-surface p-3 text-sm text-muted-foreground">
              {removeTarget.body}
            </blockquote>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="mod-reason">Moderation reason (optional)</Label>
            <Textarea
              id="mod-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-24"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setRemoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              onClick={() => {
                if (!removeTarget) return;
                updateStatus(removeTarget.id, "removed");
                setRemoveTarget(null);
                toast.success(
                  reason.trim()
                    ? "Comment removed with reason (preview)."
                    : "Comment removed (preview).",
                );
              }}
            >
              Confirm removal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
