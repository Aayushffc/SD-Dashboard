import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { SettingsSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { getSettingsData } from "@/lib/services/documentation";
import { getRbacData, type RbacData } from "@/lib/services/rbac";
import { getAzureDevOpsOAuthStatus, getGitHubOAuthStatus } from "@/lib/services/operations";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function SettingsContent({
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
  const admin = hasPermission(session, "settings:manage");
  const canManageTeam = hasPermission(session, "team:manage");
  const canEditIntegrations = hasPermission(session, "integration:write");
  const params = await searchParams;

  let data: Awaited<ReturnType<typeof getSettingsData>> | null = null;
  let rbac: RbacData = { roles: [], permissionGroups: [] };
  let githubOAuth: Awaited<ReturnType<typeof getGitHubOAuthStatus>>["oauthStatus"] | null = null;
  let azureOAuth: Awaited<ReturnType<typeof getAzureDevOpsOAuthStatus>>["oauthStatus"] | null = null;
  let dbError: string | undefined;

  try {
    const [settingsRes, ghRes, azRes, rbacRes] = await Promise.all([
      getSettingsData(),
      getGitHubOAuthStatus().catch(() => null),
      getAzureDevOpsOAuthStatus().catch(() => null),
      getRbacData().catch(() => null),
    ]);
    data = settingsRes;
    githubOAuth = ghRes?.oauthStatus ?? null;
    azureOAuth = azRes?.oauthStatus ?? null;
    if (rbacRes) rbac = rbacRes;
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Settings"
        description="GitHub & Azure OAuth connections, team access, and roles."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <SettingsWorkspace
          workspace={data.workspace}
          users={data.users}
          roles={rbac.roles}
          permissionGroups={rbac.permissionGroups}
          envStatus={data.envStatus}
          githubOAuth={githubOAuth}
          azureOAuth={azureOAuth}
          initialNotice={
            params.github === "connected"
              ? "GitHub account connected successfully."
              : params.azure === "connected"
                ? "Azure account connected successfully."
                : null
          }
          initialError={params.github_error ?? params.azure_error ?? null}
          isAdmin={admin}
          canManageTeam={canManageTeam}
          canEdit={canEditIntegrations}
        />
      )}
    </div>
  );
}

export default function SettingsPage({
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
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}
