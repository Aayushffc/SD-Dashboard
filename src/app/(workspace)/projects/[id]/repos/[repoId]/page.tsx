import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { PageHeader } from "@/components/shared/page-header";
import { RepoWorkspaceSkeleton } from "@/components/shared/page-skeleton";
import { RepositoryWorkspace } from "@/components/projects/repository-workspace";
import { hasPermission } from "@/lib/rbac";
import { getRepositoryWorkspaceData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";

async function RepositoryWorkspaceContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; repoId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id, repoId } = await params;
  const { tab } = await searchParams;
  const session = await requireAuthSession();
  const canManageIntegrations = hasPermission(session, "integration:write");
  const canEditDocs = hasPermission(session, "documentation:write");
  const canManageRestricted = hasPermission(session, "settings:manage");

  let workspace = null;
  let errorMsg: string | undefined;

  try {
    workspace = await getRepositoryWorkspaceData(repoId);
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Failed to load repository workspace.";
  }

  if (!workspace) {
    return (
      <div className="space-y-6 animate-enter">
        <div className="flex items-center justify-between gap-3">
          <PageHeader title="Repository Workspace" description="Connected GitHub repository details" />
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${id}?tab=repositories`}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to Project
            </Link>
          </Button>
        </div>
        <DbSetupNotice errorMessage={errorMsg} />
      </div>
    );
  }

  return (
    <RepositoryWorkspace
      projectId={id}
      data={workspace}
      canManageIntegrations={canManageIntegrations}
      canEditDocs={canEditDocs}
      canManageRestricted={canManageRestricted}
      initialTab={tab}
    />
  );
}

export default function RepositoryWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; repoId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<RepoWorkspaceSkeleton />}>
      <RepositoryWorkspaceContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
