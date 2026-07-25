import { MessageSquare } from "lucide-react";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export function AdminCommentsPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Comments"
        description="Review reported comments and apply moderation actions."
      />

      <AdminEmptyState
        icon={MessageSquare}
        title="Comment moderation unavailable"
        description="Comment reporting and moderation APIs are not connected yet. This page will list reported and recent comments once that backend exists."
      />
    </div>
  );
}
