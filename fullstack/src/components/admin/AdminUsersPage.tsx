import { Users } from "lucide-react";

import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Users"
        description="Search accounts and apply moderation actions."
      />

      <AdminEmptyState
        icon={Users}
        title="User administration unavailable"
        description="Account search and moderation APIs are not connected yet. Suspend, restrict, and profile actions will appear here once user admin endpoints exist."
      />
    </div>
  );
}
