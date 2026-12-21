import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ProjectsWorkspace } from "@/components/projects/projects-workspace";
import { getProjectsData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace } from "@/lib/rbac";

async function ProjectsContent() {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.role);

  let data: Awaited<ReturnType<typeof getProjectsData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getProjectsData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Projects"
        description="Software projects linked to GitHub repositories and Azure DevOps boards."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <ProjectsWorkspace
          projects={data.projects}
          users={data.users}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectsContent />
    </Suspense>
  );
}
