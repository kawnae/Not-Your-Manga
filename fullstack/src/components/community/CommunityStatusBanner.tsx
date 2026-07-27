import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";

import { getOwnCommunityAccess } from "@/features/community/comment.functions";
import { commentQueryKeys } from "@/features/community/comment.query-keys";
import { useAuth } from "@/lib/auth";

/**
 * Soft notice for suspended community access.
 * Does not gate privacy export/deletion — those remain available in settings.
 */
export function CommunityStatusBanner({ className }: { className?: string }) {
  const { user } = useAuth();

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

  if (!user || !accessQuery.data) return null;

  const access = accessQuery.data;
  if (access.isCommunityActive && !access.isBanned) return null;

  if (access.isBanned || access.status === "banned") {
    return (
      <div
        role="status"
        className={
          className ??
          "flex gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-foreground"
        }
      >
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
          strokeWidth={1.75}
          aria-hidden
        />
        <div className="min-w-0 space-y-1">
          <p className="font-medium">Community access revoked</p>
          <p className="text-muted-foreground">
            Your account cannot post comments, report content, or update library
            progress. You can still export or delete your data in{" "}
            <Link
              to="/settings/security"
              search={{ enroll: undefined }}
              className="underline underline-offset-2 hover:text-foreground"
            >
              privacy settings
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={
        className ??
        "flex gap-3 rounded-md border border-border bg-surface px-4 py-3 text-sm text-foreground"
      }
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden
      />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">Community access suspended</p>
        <p className="text-muted-foreground">
          You cannot post, report, bookmark, or update reading progress
          {access.suspendedUntil
            ? ` until ${new Date(access.suspendedUntil).toLocaleString()}`
            : ""}
          . Profile and privacy tools remain available.
        </p>
      </div>
    </div>
  );
}
