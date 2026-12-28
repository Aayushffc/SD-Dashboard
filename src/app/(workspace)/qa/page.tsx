import { Suspense } from "react";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { QaWorkspace } from "@/components/qa/qa-workspace";
import { hasPermission } from "@/lib/rbac";
import { getQaWorkspaceData } from "@/lib/services/qa";
import { requireAuthSession } from "@/lib/session";

async function QaContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; tab?: string }>;
}) {
  const { projectId, tab } = await searchParams;
  const session = await requireAuthSession();
  const canWriteQa = hasPermission(session, "qa:write");
  const canApproveQa = hasPermission(session, "qa:approve");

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
        description="Manage repository test discovery, structured test suites & cases, AI test planning, CI & manual runs, defects, and release quality gates."
      />
      {!data ? (
        <DbSetupNotice errorMessage={errorMsg} />
      ) : (
        <QaWorkspace
          data={data}
          canWriteQa={canWriteQa}
          canApproveQa={canApproveQa}
          initialProjectId={projectId}
          initialTab={tab}
        />
      )}
    </div>
  );
}

export default function QaPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; tab?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <QaContent searchParams={searchParams} />
    </Suspense>
  );
}
