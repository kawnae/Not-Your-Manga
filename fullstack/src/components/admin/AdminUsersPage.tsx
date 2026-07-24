import { useMemo, useState } from "react";
import { Users } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ADMIN_FIXTURE_NOTICE, initialAdminUsers } from "@/lib/admin/fixtures";
import type { AccountStatus, AdminUser } from "@/lib/admin/types";

export function AdminUsersPage() {
  const [items, setItems] = useState(initialAdminUsers);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [reportFilter, setReportFilter] = useState("all");
  const [sort, setSort] = useState("joined");
  const [confirm, setConfirm] = useState<{
    user: AdminUser;
    action: "suspend" | "unsuspend" | "restrict";
  } | null>(null);

  const filtered = useMemo(() => {
    let next = [...items];
    const q = query.trim().toLowerCase();
    if (q) {
      next = next.filter(
        (user) =>
          user.username.includes(q) ||
          user.displayName.toLowerCase().includes(q),
      );
    }
    if (status !== "all") {
      next = next.filter((user) => user.status === status);
    }
    if (reportFilter === "reported") {
      next = next.filter((user) => user.reportCount > 0);
    } else if (reportFilter === "clean") {
      next = next.filter((user) => user.reportCount === 0);
    }
    if (sort === "joined") {
      next.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
    } else {
      next.sort((a, b) => b.reportCount - a.reportCount);
    }
    return next;
  }, [items, query, status, reportFilter, sort]);

  function applyAction() {
    if (!confirm) return;
    const { user, action } = confirm;
    let nextStatus: AccountStatus = user.status;
    if (action === "suspend") nextStatus = "suspended";
    if (action === "unsuspend") nextStatus = "active";
    if (action === "restrict") nextStatus = "comment_restricted";

    setItems((prev) =>
      prev.map((item) =>
        item.id === user.id ? { ...item, status: nextStatus } : item,
      ),
    );
    setConfirm(null);
    toast.success("User moderation updated in preview state.");
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Users"
        description="Search accounts and apply temporary moderation actions. No emails, tokens, or role promotion."
      />
      <p className="font-meta text-xs text-muted-foreground">
        {ADMIN_FIXTURE_NOTICE}
      </p>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search username or display name…"
          className="min-h-11 md:col-span-2"
          aria-label="Search users"
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="min-h-11" aria-label="Account status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="comment_restricted">
              Comment restricted
            </SelectItem>
          </SelectContent>
        </Select>
        <Select value={reportFilter} onValueChange={setReportFilter}>
          <SelectTrigger className="min-h-11" aria-label="Report status">
            <SelectValue placeholder="Reports" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All report states</SelectItem>
            <SelectItem value="reported">Has reports</SelectItem>
            <SelectItem value="clean">No reports</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex justify-end">
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="min-h-11 w-48" aria-label="Sort users">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="joined">Join date</SelectItem>
            <SelectItem value="reports">Reports</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <AdminEmptyState
          icon={Users}
          title="No users match"
          description="Try a different search or filter."
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border bg-surface font-meta text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 font-medium">Comments</th>
                  <th className="px-4 py-3 font-medium">Reports</th>
                  <th className="px-4 py-3 font-medium">Last active</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((user) => (
                  <tr key={user.id} className="bg-card">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-surface font-display text-xs font-semibold">
                          {user.initial}
                        </span>
                        <div>
                          <p className="font-medium">{user.displayName}</p>
                          <p className="font-meta text-xs text-muted-foreground">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <AdminStatusBadge
                        label={user.status.replaceAll("_", " ")}
                        tone={
                          user.status === "suspended" ? "danger" : "neutral"
                        }
                      />
                    </td>
                    <td className="px-4 py-3 font-meta">{user.joinedAt}</td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {user.commentCount}
                    </td>
                    <td className="px-4 py-3 font-meta tabular-nums">
                      {user.reportCount}
                    </td>
                    <td className="px-4 py-3 font-meta text-muted-foreground">
                      {user.lastActive}
                    </td>
                    <td className="px-4 py-3">
                      <UserActions
                        user={user}
                        onAction={(action) => setConfirm({ user, action })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {filtered.map((user) => (
              <li
                key={user.id}
                className="space-y-3 rounded-lg border border-border bg-card p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-surface font-display text-sm font-semibold">
                    {user.initial}
                  </span>
                  <div>
                    <p className="font-medium">{user.displayName}</p>
                    <p className="font-meta text-xs text-muted-foreground">
                      @{user.username}
                    </p>
                  </div>
                </div>
                <AdminStatusBadge label={user.status.replaceAll("_", " ")} />
                <p className="font-meta text-xs text-muted-foreground">
                  Joined {user.joinedAt} · {user.commentCount} comments ·{" "}
                  {user.reportCount} reports · {user.lastActive}
                </p>
                <UserActions
                  user={user}
                  onAction={(action) => setConfirm({ user, action })}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={Boolean(confirm)}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirm?.action === "suspend"
                ? "Temporarily suspend user?"
                : confirm?.action === "unsuspend"
                  ? "Unsuspend user?"
                  : "Restrict commenting?"}
            </DialogTitle>
            <DialogDescription>
              Preview-only moderation for @{confirm?.user.username}. No Auth
              admin APIs are called.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setConfirm(null)}
            >
              Cancel
            </Button>
            <Button type="button" className="min-h-11" onClick={applyAction}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UserActions({
  user,
  onAction,
}: {
  user: AdminUser;
  onAction: (action: "suspend" | "unsuspend" | "restrict") => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" className="min-h-11" disabled>
        View public profile
      </Button>
      <Button type="button" variant="ghost" className="min-h-11" disabled>
        Moderation history
      </Button>
      {user.status === "suspended" ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => onAction("unsuspend")}
        >
          Unsuspend
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => onAction("suspend")}
        >
          Suspend
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        className="min-h-11"
        onClick={() => onAction("restrict")}
      >
        Restrict commenting
      </Button>
    </div>
  );
}
