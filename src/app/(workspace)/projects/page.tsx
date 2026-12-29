import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectsSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ProjectsWorkspace } from "@/components/projects/projects-workspace";
import {
  getAzureDevOpsOAuthStatus,
  getGitHubOAuthStatus,
  getProjectsData,
} from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace } from "@/lib/rbac";

async function ProjectsContent({
  searchParams,
}: {
  searchParams: Promise<{
    github?: string;
    github_error?: string;
    azure?: string;
    azure_error?: string;
  }>;
}) {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.permissions);
  const params = await searchParams;

  let projectsData: Awaited<ReturnType<typeof getProjectsData>> | null = null;
  let githubOAuth: Awaited<ReturnType<typeof getGitHubOAuthStatus>>["oauthStatus"] | null = null;
  let azureOAuth: Awaited<ReturnType<typeof getAzureDevOpsOAuthStatus>>["oauthStatus"] | null = null;
  let azureDefaults: { defaultOrganization: string; hasEnvPat: boolean } = {
    defaultOrganization: "",
    hasEnvPat: false,
  };
  let dbError: string | undefined;

  try {
    const [projRes, ghRes, azRes] = await Promise.all([
      getProjectsData(),
      getGitHubOAuthStatus().catch(() => null),
      getAzureDevOpsOAuthStatus().catch(() => null),
    ]);
    projectsData = projRes;
    githubOAuth = ghRes?.oauthStatus ?? null;
    azureOAuth = azRes?.oauthStatus ?? null;
    if (azRes) {
      azureDefaults = {
        defaultOrganization: azRes.defaultOrganization ?? "",
        hasEnvPat: azRes.hasEnvPat,
      };
    }
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Projects"
        description="Central hub for every software project with connected GitHub repositories, Azure Boards, Release Notes, and delivery channels."
      />

      {!projectsData ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <ProjectsWorkspace
          projects={projectsData.projects}
          users={projectsData.users}
          githubOAuth={githubOAuth}
          azureOAuth={azureOAuth}
          azureDefaults={azureDefaults}
          initialNotice={
            params.github === "connected"
              ? "GitHub OAuth connected successfully."
              : params.azure === "connected"
                ? "Azure OAuth connected successfully."
                : null
          }
          initialError={params.github_error ?? params.azure_error ?? null}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{
    github?: string;
    github_error?: string;
    azure?: string;
    azure_error?: string;
  }>;
}) {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent searchParams={searchParams} />
    </Suspense>
  );
}
