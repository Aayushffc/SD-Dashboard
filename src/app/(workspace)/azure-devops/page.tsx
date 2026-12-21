import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { AzureWorkspace } from "@/components/azure-devops/azure-workspace";
import { getAzureDevOpsData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace } from "@/lib/rbac";

async function AzureContent() {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.role);

  let data: Awaited<ReturnType<typeof getAzureDevOpsData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getAzureDevOpsData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Azure DevOps"
        description="Sync work items and sprint tasks directly from Azure Boards."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <AzureWorkspace
          connections={data.connections}
          workItems={data.workItems}
          projects={data.projects}
          briefs={data.briefs ?? []}
          hasEnvPat={data.hasEnvPat}
          defaultOrganization={data.defaultOrganization}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function AzureDevOpsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AzureContent />
    </Suspense>
  );
}
