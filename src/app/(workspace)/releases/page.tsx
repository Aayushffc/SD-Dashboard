import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { ReleasesSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ReleasesWorkspace } from "@/components/releases/releases-workspace";
import { getReleasesWorkspaceData } from "@/lib/services/releases";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function ReleasesContent() {
  const session = await requireAuthSession();
  const canEdit = hasPermission(session, "release:write");

  let data: Awaited<ReturnType<typeof getReleasesWorkspaceData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getReleasesWorkspaceData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to load releases workspace.";
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        title="Release Management"
        description="Manage versions, change collection, release notes, and publishing across channels."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <ReleasesWorkspace initialData={data} canEdit={canEdit} />
      )}
    </div>
  );
}

export default function ReleasesPage() {
  return (
    <Suspense fallback={<ReleasesSkeleton />}>
      <ReleasesContent />
    </Suspense>
  );
}
