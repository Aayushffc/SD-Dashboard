import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectDetailSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { Button } from "@/components/ui/button";
import { ProjectDetailWorkspace } from "@/components/projects/project-detail-workspace";
import {
  getAzureDevOpsOAuthStatus,
  getGitHubOAuthStatus,
  getProjectDetailData,
  type GitHubConnectedAccount,
} from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace, hasPermission } from "@/lib/rbac";

async function ProjectDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; azure?: string; azure_error?: string }>;
}) {
  const session = await requireAuthSession();
  const [{ id }, { tab, azure, azure_error }] = await Promise.all([params, searchParams]);
  const canEdit = canEditWorkspace(session.permissions);
  const canManageIntegrations = hasPermission(session.permissions, "integration:write");
  const canManageRestricted = hasPermission(session.permissions, "settings:manage");

  let detail: Awaited<ReturnType<typeof getProjectDetailData>> | null = null;
  let hasGitHubAuth = false;
  let githubAccounts: GitHubConnectedAccount[] = [];
  let azureOAuth: Awaited<ReturnType<typeof getAzureDevOpsOAuthStatus>>["oauthStatus"] | null = null;
  let azureDefaults: { defaultOrganization: string; hasEnvPat: boolean } = {
    defaultOrganization: "",
    hasEnvPat: false,
  };
  let dbError: string | undefined;

  try {
    const [res, ghRes, azRes] = await Promise.all([
      getProjectDetailData(id),
      getGitHubOAuthStatus().catch(() => null),
      getAzureDevOpsOAuthStatus().catch(() => null),
    ]);
    detail = res;
    hasGitHubAuth = Boolean(
      ghRes?.oauthStatus?.connected || ghRes?.oauthStatus?.patConfigured,
    );
    githubAccounts = ghRes?.oauthStatus?.accounts ?? [];
    azureOAuth = azRes?.oauthStatus ?? null;
    if (azRes) {
      azureDefaults = {
        defaultOrganization: azRes.defaultOrganization ?? "",
        hasEnvPat: azRes.hasEnvPat,
      };
    }
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to load project.";
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader
          title={detail ? `${detail.project.name}` : "Project Hub"}
          description={
            detail
              ? `${detail.project.code}${detail.project.techStack ? ` · ${detail.project.techStack}` : ""}`
              : "Project workspace"
          }
        />
        <Button variant="outline" size="sm" asChild>
          <Link href="/projects">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            All Projects
          </Link>
        </Button>
      </div>

      {!detail ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <ProjectDetailWorkspace
          project={detail.project}
          users={detail.users}
          hasGitHubAuth={hasGitHubAuth}
          githubAccounts={githubAccounts}
          azureOAuth={azureOAuth}
          azureDefaults={azureDefaults}
          initialNotice={
            azure === "connected" ? "Azure OAuth connected successfully." : null
          }
          initialError={azure_error ?? null}
          canEdit={canEdit}
          canManageIntegrations={canManageIntegrations}
          canManageRestricted={canManageRestricted}
          initialTab={tab}
        />
      )}
    </div>
  );
}

export default function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; azure?: string; azure_error?: string }>;
}) {
  return (
    <Suspense fallback={<ProjectDetailSkeleton />}>
      <ProjectDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
