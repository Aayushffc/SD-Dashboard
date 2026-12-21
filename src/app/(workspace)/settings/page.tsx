import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { getSettingsData } from "@/lib/services/documentation";
import { requireAuthSession } from "@/lib/session";
import { isAdmin } from "@/lib/rbac";

async function SettingsContent() {
  const session = await requireAuthSession();
  const admin = isAdmin(session.role);

  let data: Awaited<ReturnType<typeof getSettingsData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getSettingsData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Settings"
        description="Workspace configuration, integration credentials status, and access control."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <SettingsWorkspace
          workspace={data.workspace}
          users={data.users}
          envStatus={data.envStatus}
          isAdmin={admin}
        />
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
