import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Flag, ShieldCheck, Users } from "lucide-react";

import { AdminErrorState } from "@/components/admin/AdminErrorState";
import { AdminLoadingSkeleton } from "@/components/admin/AdminLoadingSkeleton";
import { AdminMetricCard } from "@/components/admin/AdminMetricCard";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { getOpenReportCount } from "@/features/community/moderation.functions";
import { moderationQueryKeys } from "@/features/community/comment.query-keys";
import { ADMIN_QUERY_STALE_TIME } from "@/lib/admin/query-options";

export function AdminOverviewPage() {
  const reports = useQuery({
    queryKey: moderationQueryKeys.openReportCount(),
    staleTime: ADMIN_QUERY_STALE_TIME,
    queryFn: async () => {
      const result = await getOpenReportCount();
      if (!result.ok) throw new Error(result.error.message);
      return result.data.count;
    },
  });

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Overview"
        description="Moderation, user administration and security operations. Catalogue publishing has been retired."
      />
      {reports.isPending ? (
        <AdminLoadingSkeleton rows={3} />
      ) : reports.error ? (
        <AdminErrorState
          description="Could not load moderation metrics."
          onRetry={() => void reports.refetch()}
        />
      ) : (
        <>
          <section
            className="grid gap-3 sm:grid-cols-3"
            aria-label="Administration overview"
          >
            <AdminMetricCard
              label="Open reports"
              value={(reports.data ?? 0).toLocaleString()}
              context="Awaiting moderator review"
              icon={Flag}
            />
            <AdminMetricCard
              label="User controls"
              value="Active"
              context="Suspensions, bans and reinstatement"
              icon={Users}
            />
            <AdminMetricCard
              label="Admin security"
              value="AAL2"
              context="Protected administrative access"
              icon={ShieldCheck}
            />
          </section>
          <section className="grid gap-3 sm:grid-cols-3">
            <Button asChild variant="outline">
              <Link to="/admin/comments">Review comments</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/users">Manage users</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/security" search={{ enroll: undefined }}>
                Security audit
              </Link>
            </Button>
          </section>
        </>
      )}
    </div>
  );
}
