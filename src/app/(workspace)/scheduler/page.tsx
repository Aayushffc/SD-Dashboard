import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { SchedulerWorkspace } from "@/components/scheduler/scheduler-workspace";
import { getSchedulerWorkspaceData } from "@/lib/services/scheduler";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace, hasPermission } from "@/lib/rbac";

async function SchedulerContent() {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.permissions);
  const canApprove = hasPermission(session.permissions, "scheduler:approve");

  let data: Awaited<ReturnType<typeof getSchedulerWorkspaceData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getSchedulerWorkspaceData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to load scheduler workspace.";
  }

  return (
    <div className="animate-enter">
      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <SchedulerWorkspace
          initialData={data}
          canEdit={canEdit}
          canApprove={canApprove}
        />
      )}
    </div>
  );
}

export default function SchedulerPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SchedulerContent />
    </Suspense>
  );
}
