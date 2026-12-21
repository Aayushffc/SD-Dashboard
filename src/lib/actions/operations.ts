"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type { ProjectStatus } from "@/lib/domain-types";

export async function createProjectAction(input: {
  code: string;
  name: string;
  description?: string | null;
  status: ProjectStatus;
  techStack?: string | null;
  ownerId?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    await apiPost("/projects", input, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create project",
    };
  }
}

export async function updateProjectAction(
  projectId: string,
  input: {
    code: string;
    name: string;
    description?: string | null;
    status: ProjectStatus;
    techStack?: string | null;
    ownerId?: string | null;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(`/projects/${projectId}`, input, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update project",
    };
  }
}

export async function deleteProjectAction(projectId: string) {
  try {
    const session = await requirePermission("module:write");
    await apiDelete(`/projects/${projectId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/azure-devops");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete project",
    };
  }
}

export async function getGitHubOAuthUrlAction() {
  try {
    const session = await requirePermission("module:write");
    const res = await apiGet<{ url: string }>("/github/oauth/url", session.accessToken);
    return { ok: true as const, url: res.url };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to start GitHub OAuth",
    };
  }
}

export async function disconnectGitHubOAuthAction() {
  try {
    const session = await requirePermission("module:write");
    await apiDelete("/github/oauth", session.accessToken);
    revalidatePath("/github");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to disconnect GitHub",
    };
  }
}

export interface AccessibleGitHubRepo {
  id: number;
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  defaultBranch: string;
  url: string;
}

export async function fetchAvailableGitHubReposAction() {
  try {
    const session = await requirePermission("module:write");
    const repos = await apiGet<AccessibleGitHubRepo[]>(
      "/github/available-repos",
      session.accessToken
    );
    return { ok: true as const, repos };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load GitHub repositories",
    };
  }
}

export async function connectAndSyncGitHubRepoAction(input: {
  repoInput: string;
  projectId?: string | null;
  token?: string | null;
  importReadmeToDocs?: boolean;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      fullName: string;
      runsCount: number;
      prsCount: number;
    }>("/github/repos/connect", input, session.accessToken);

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/documentation");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to connect GitHub repository",
    };
  }
}

export async function syncGitHubRepoAction(
  repositoryId: string,
  optionalToken?: string | null
) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      fullName: string;
      runsCount: number;
      prsCount: number;
    }>(
      `/github/repos/${repositoryId}/sync`,
      { token: optionalToken ?? null },
      session.accessToken
    );

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/documentation");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync repository",
    };
  }
}

export async function deleteGitHubRepoAction(repositoryId: string) {
  try {
    const session = await requirePermission("module:write");
    await apiDelete(`/github/repos/${repositoryId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove repository",
    };
  }
}

export async function connectAndSyncAzureDevOpsAction(input: {
  projectId: string;
  organization: string;
  azureProject: string;
  pat?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      syncedCount: number;
      message: string | null;
    }>("/azure-devops/connect", input, session.accessToken);

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/azure-devops");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync Azure DevOps",
    };
  }
}

export async function deleteAzureConnectionAction(connectionId: string) {
  try {
    const session = await requirePermission("module:write");
    await apiDelete(`/azure-devops/connections/${connectionId}`, session.accessToken);
    revalidatePath("/azure-devops");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove connection",
    };
  }
}
