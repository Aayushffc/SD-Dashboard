import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { GitHubWorkspace } from "@/components/github/github-workspace";
import { getGitHubData } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace } from "@/lib/rbac";

async function GitHubContent({
  searchParams,
}: {
  searchParams: Promise<{ github?: string; github_error?: string }>;
}) {
  const session = await requireAuthSession();
  const canEdit = canEditWorkspace(session.role);
  const params = await searchParams;

  let data: Awaited<ReturnType<typeof getGitHubData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getGitHubData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="GitHub & Actions"
        description="Connect GitHub OAuth to import repository READMEs, pull requests, and GitHub Actions results."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <GitHubWorkspace
          repositories={data.repositories}
          workflowRuns={data.workflowRuns}
          pullRequests={data.pullRequests}
          projects={data.projects}
          oauthStatus={data.oauthStatus}
          initialNotice={
            params.github === "connected"
              ? "GitHub OAuth connected successfully."
              : null
          }
          initialError={params.github_error ?? null}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function GitHubPage({
  searchParams,
}: {
  searchParams: Promise<{ github?: string; github_error?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GitHubContent searchParams={searchParams} />
    </Suspense>
  );
}
