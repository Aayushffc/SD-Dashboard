import { Suspense } from "react";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { PageHeader } from "@/components/shared/page-header";
import { QaSkeleton } from "@/components/shared/page-skeleton";
import { QaWorkspace } from "@/components/qa/qa-workspace";
import { hasPermission } from "@/lib/rbac";
import { getQaWorkspaceData } from "@/lib/services/qa";
import { requireAuthSession } from "@/lib/session";

async function QaContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; repositoryId?: string; tab?: string }>;
}) {
  const { projectId, repositoryId, tab } = await searchParams;
  const session = await requireAuthSession();
  const canWriteQa = hasPermission(session, "qa:write");

  let data = null;
  let errorMsg: string | undefined;

  try {
    data = await getQaWorkspaceData(projectId);
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Failed to load Testing & QA workspace.";
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        title="Testing & QA"
        description="Automated repository test discovery, GitHub Actions CI results, and AI test gap analysis."
      />
      {!data ? (
        <DbSetupNotice errorMessage={errorMsg} />
      ) : (
        <QaWorkspace
          data={data}
          canWriteQa={canWriteQa}
          initialProjectId={projectId}
          initialRepoId={repositoryId}
          initialTab={tab}
        />
      )}
    </div>
  );
}

export default function QaPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; repositoryId?: string; tab?: string }>;
}) {
  return (
    <Suspense fallback={<QaSkeleton />}>
      <QaContent searchParams={searchParams} />
    </Suspense>
  );
}
