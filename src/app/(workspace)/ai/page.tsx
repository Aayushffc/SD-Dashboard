import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { AiWorkspace } from "@/components/ai/ai-workspace";
import { getAiWorkspaceData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function AiContent() {
  const session = await requireAuthSession();
  const canEdit = hasPermission(session, "integration:write");

  let data: Awaited<ReturnType<typeof getAiWorkspaceData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getAiWorkspaceData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        title="AI Workspace"
        description="Turn plain-English requirements into structured Azure Boards tickets using your project code and docs."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <AiWorkspace
          aiConfigured={data.aiConfigured}
          provider={data.provider}
          model={data.model}
          projects={data.projects}
          repositories={data.repositories}
          azureConnections={data.azureConnections}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function AiPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AiContent />
    </Suspense>
  );
}
