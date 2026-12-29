import { Suspense } from "react";
import { ReleaseDetailSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ReleaseDetailWorkspace } from "@/components/releases/release-detail-workspace";
import { getReleaseDetailWorkspaceData } from "@/lib/services/releases";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function ReleaseDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuthSession();
  const { id } = await params;
  const canEdit = hasPermission(session, "release:write");
  const canApprove = hasPermission(session.permissions, "release:approve");

  let data: Awaited<ReturnType<typeof getReleaseDetailWorkspaceData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getReleaseDetailWorkspaceData(id);
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to load release details.";
  }

  return (
    <div className="animate-enter">
      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <ReleaseDetailWorkspace
          release={data.release}
          workspace={data.workspace}
          canEdit={canEdit}
          canApprove={canApprove}
        />
      )}
    </div>
  );
}

export default function ReleaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ReleaseDetailSkeleton />}>
      <ReleaseDetailContent params={params} />
    </Suspense>
  );
}
