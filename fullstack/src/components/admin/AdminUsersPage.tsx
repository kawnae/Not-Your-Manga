import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Search, Users } from "lucide-react";
import { toast } from "sonner";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { SuspensionUntilField } from "@/components/admin/SuspensionUntilField";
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
import {
  adminSetUserModeration,
  listAdminUsers,
  listModerationAudit,
} from "@/features/community/moderation.functions";
import { moderationQueryKeys } from "@/features/community/comment.query-keys";
import {
  USER_MODERATION_STATUSES,
  type UserModerationStatus,
} from "@/features/community/moderation.schemas";
import type { AdminUserListItem } from "@/features/community/moderation.types";
import {
  createDefaultSuspensionState,
  formatSuspensionListLabel,
  formatSuspensionRelative,
  formatSuspensionTimezoneLabel,
  type SuspensionDurationPresetId,
  validateSuspensionLocalDateTime,
} from "@/features/community/suspension-datetime";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";

const PAGE_SIZE = 20;

const statusTone = {
  active: "success",
  suspended: "warning",
  banned: "danger",
} as const;

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

function formatSuspendedUserSummary(suspendedUntil: string): string {
  const relative = formatSuspensionRelative(suspendedUntil);
  const label = formatSuspensionListLabel(suspendedUntil);
  return relative ? `${label} (${relative})` : label;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<UserModerationStatus | "all">("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminUserListItem | null>(null);
  const [action, setAction] = useState<
    "warn" | "suspend" | "ban" | "reinstate"
  >("suspend");
  const [internalNote, setInternalNote] = useState("");
  const [reasonCode, setReasonCode] = useState("");
  const [suspensionPreset, setSuspensionPreset] =
    useState<SuspensionDurationPresetId>(createDefaultSuspensionState().preset);
  const [suspendedUntilLocal, setSuspendedUntilLocal] = useState(
    createDefaultSuspensionState().localValue,
  );
  const [banConfirmation, setBanConfirmation] = useState("");

  const suspensionValidation = useMemo(
    () =>
      action === "suspend"
        ? validateSuspensionLocalDateTime(suspendedUntilLocal)
        : null,
    [action, suspendedUntilLocal],
  );

  const filters = useMemo(
    () => ({
      search: search.trim() || null,
      status: status === "all" ? null : status,
      page,
      pageSize: PAGE_SIZE,
    }),
    [search, status, page],
  );

  const usersQuery = useQuery({
    queryKey: moderationQueryKeys.users(filters),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await listAdminUsers({ data: filters });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const auditQuery = useQuery({
    queryKey: moderationQueryKeys.audit({
      targetUserId: selected?.id ?? null,
      page: 1,
      pageSize: 10,
    }),
    staleTime: ADMIN_QUERY_STALE_TIME,
    enabled: Boolean(selected),
    queryFn: async () => {
      if (!selected) throw new Error("No user selected.");
      const result = await listModerationAudit({
        data: {
          targetUserId: selected.id,
          page: 1,
          pageSize: 10,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const moderationMutation = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("No user selected.");

      let suspendedUntil: string | null = null;
      if (action === "suspend") {
        const validation = validateSuspensionLocalDateTime(suspendedUntilLocal);
        if (!validation.ok) {
          throw new Error(validation.message);
        }
        suspendedUntil = validation.utcIso;
      }

      const result = await adminSetUserModeration({
        data: {
          targetUserId: selected.id,
          action,
          reasonCode: reasonCode.trim() || null,
          internalNote,
          suspendedUntil,
          banConfirmation: action === "ban" ? banConfirmation : null,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: async (_data, _variables, _context) => {
      if (action === "suspend" && suspensionValidation?.ok) {
        toast.success(
          `${formatSuspensionListLabel(suspensionValidation.utcIso)} · ${formatSuspensionTimezoneLabel()}`,
        );
      } else {
        toast.success("User moderation updated");
      }
      setInternalNote("");
      setBanConfirmation("");
      setReasonCode("");
      const defaults = createDefaultSuspensionState();
      setSuspensionPreset(defaults.preset);
      setSuspendedUntilLocal(defaults.localValue);
      await queryClient.invalidateQueries({
        queryKey: moderationQueryKeys.all,
      });
      setSelected(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const totalPages = Math.max(
    1,
    Math.ceil((usersQuery.data?.total ?? 0) / PAGE_SIZE),
  );

  const resetSuspensionFields = () => {
    const defaults = createDefaultSuspensionState();
    setSuspensionPreset(defaults.preset);
    setSuspendedUntilLocal(defaults.localValue);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Users"
        description="Search accounts and apply moderation actions. Email is omitted from the list."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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
            placeholder="Search username"
            className="pl-9"
          />
        </div>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as UserModerationStatus | "all");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {USER_MODERATION_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {usersQuery.isPending ? (
        <AdminLoadingSkeleton rows={6} />
      ) : usersQuery.error ? (
        <AdminErrorState
          description={
            errorMessage(usersQuery.error) ?? "Could not load users."
          }
          onRetry={() => void usersQuery.refetch()}
        />
      ) : (usersQuery.data?.items.length ?? 0) === 0 ? (
        <AdminEmptyState
          icon={Users}
          title="No users found"
          description="Try a different search or status filter."
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {usersQuery.data?.items.map((user) => (
            <li
              key={user.id}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-sm font-semibold text-foreground"
                >
                  {user.initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {user.username ? `@${user.username}` : "User"}
                  </p>
                  <p className="font-meta text-xs text-muted-foreground">
                    @{user.username ?? "unset"} · {user.role} ·{" "}
                    {user.commentCount} comments · {user.openReportCountAgainst}{" "}
                    open reports against
                  </p>
                  <p className="mt-1 font-meta text-xs text-muted-foreground">
                    Joined{" "}
                    {formatDistanceToNow(new Date(user.joinedAt), {
                      addSuffix: true,
                    })}
                    {user.suspendedUntil
                      ? ` · ${formatSuspendedUserSummary(user.suspendedUntil)}`
                      : ""}
                  </p>
                  {user.suspendedUntil ? (
                    <p className="font-meta text-xs text-muted-foreground">
                      {formatSuspensionTimezoneLabel()}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <AdminStatusBadge
                  label={user.status}
                  tone={statusTone[user.status]}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={user.role === "admin"}
                  onClick={() => {
                    setSelected(user);
                    setAction(
                      user.status === "active" ? "suspend" : "reinstate",
                    );
                    setInternalNote("");
                    setBanConfirmation("");
                    resetSuspensionFields();
                  }}
                >
                  Moderate
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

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
        open={selected != null}
        onOpenChange={(next) => {
          if (!next) setSelected(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Moderate @{selected?.username ?? "user"}</DialogTitle>
            <DialogDescription>
              Product moderation status is the source of truth. Permanent bans
              also sync Auth ban_duration.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Action</Label>
              <Select
                value={action}
                onValueChange={(value) => {
                  const nextAction = value as
                    "warn" | "suspend" | "ban" | "reinstate";
                  setAction(nextAction);
                  if (nextAction === "suspend") {
                    resetSuspensionFields();
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="warn">Warn (audit only)</SelectItem>
                  <SelectItem value="suspend">Suspend</SelectItem>
                  <SelectItem value="ban">Permanent ban</SelectItem>
                  <SelectItem value="reinstate">Reinstate</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {action === "suspend" ? (
              <SuspensionUntilField
                preset={suspensionPreset}
                localValue={suspendedUntilLocal}
                onPresetChange={setSuspensionPreset}
                onLocalValueChange={setSuspendedUntilLocal}
              />
            ) : null}

            {action === "ban" ? (
              <div className="space-y-2">
                <Label htmlFor="ban-confirm">
                  Type BAN to confirm permanent ban
                </Label>
                <Input
                  id="ban-confirm"
                  value={banConfirmation}
                  onChange={(event) => setBanConfirmation(event.target.value)}
                  autoComplete="off"
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="reason-code">Reason code (optional)</Label>
              <Input
                id="reason-code"
                value={reasonCode}
                onChange={(event) => setReasonCode(event.target.value)}
                maxLength={64}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="user-note">Internal note</Label>
              <Textarea
                id="user-note"
                value={internalNote}
                onChange={(event) => setInternalNote(event.target.value)}
                minLength={3}
                rows={3}
              />
            </div>

            <div className="rounded-md border border-border bg-surface px-3 py-2">
              <p className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
                Recent moderation history
              </p>
              {auditQuery.isPending ? (
                <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
              ) : (auditQuery.data?.items.length ?? 0) === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  No prior actions.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {auditQuery.data?.items.map((item) => (
                    <li
                      key={item.id}
                      className="font-meta text-xs text-muted-foreground"
                    >
                      {item.actionType} ·{" "}
                      {formatDistanceToNow(new Date(item.createdAt), {
                        addSuffix: true,
                      })}
                      {item.actorUsername ? ` · @${item.actorUsername}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelected(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                moderationMutation.isPending ||
                internalNote.trim().length < 3 ||
                (action === "ban" && banConfirmation !== "BAN") ||
                (action === "suspend" && suspensionValidation?.ok !== true)
              }
              onClick={() => moderationMutation.mutate()}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
