import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { TicketGeneratorWorkspace } from "@/components/tickets/ticket-generator-workspace";
import { getAiWorkspaceData, getRequirementsList } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function TicketsContent() {
  const session = await requireAuthSession();
  const canEdit = hasPermission(session, "integration:write");

  let data: Awaited<ReturnType<typeof getAiWorkspaceData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getAiWorkspaceData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  const requirements = data ? await getRequirementsList().catch(() => []) : [];

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        title="Ticket Generator"
        description="Turn requirements into Azure Boards-ready tickets with AI or with built-in deterministic templates."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <TicketGeneratorWorkspace
          aiConfigured={data.aiConfigured}
          provider={data.provider}
          model={data.model}
          projects={data.projects}
          repositories={data.repositories}
          azureConnections={data.azureConnections}
          requirements={requirements}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TicketsContent />
    </Suspense>
  );
}
