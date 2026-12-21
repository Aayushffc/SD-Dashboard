import { Suspense } from "react";
import Link from "next/link";
import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { AiWorkspace } from "@/components/ai/ai-workspace";
import { getAiWorkspaceData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace } from "@/lib/rbac";

async function AiContent() {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.role);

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
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link href="/settings">
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              Settings
            </Link>
          </Button>
        }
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
