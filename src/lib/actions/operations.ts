"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { requireAuthSession, requirePermission } from "@/lib/session";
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

import type {
  DiscoveredAzureProject,
  GenerateTicketsResponse,
  GitHubRepoDetails,
} from "@/lib/services/operations";

export async function saveGitHubPatAction(token: string) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{ saved: boolean; githubUsername: string }>(
      "/github/pat",
      { token },
      session.accessToken
    );
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save GitHub PAT",
    };
  }
}

export async function clearGitHubPatAction() {
  try {
    const session = await requirePermission("module:write");
    await apiDelete("/github/pat", session.accessToken);
    revalidatePath("/github");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to clear GitHub PAT",
    };
  }
}

export async function connectAndSyncGitHubRepoAction(input: {
  repoInput: string;
  projectId?: string | null;
  autoCreateProject?: boolean;
  token?: string | null;
  importReadmeToDocs?: boolean;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      fullName: string;
      runsCount: number;
      prsCount: number;
      docsImportedCount?: number;
      projectCode?: string | null;
      projectName?: string | null;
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
      docsImportedCount?: number;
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

export async function fetchGitHubRepoDetailsAction(repositoryId: string) {
  try {
    const session = await requireAuthSession();
    const details = await apiGet<GitHubRepoDetails>(
      `/github/repos/${repositoryId}/details`,
      session.accessToken
    );
    return { ok: true as const, details };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load repository details",
    };
  }
}

export async function fetchGitHubRepoFileAction(repositoryId: string, filePath: string) {
  try {
    const session = await requireAuthSession();
    const file = await apiGet<{ path: string; content: string }>(
      `/github/repos/${repositoryId}/file?path=${encodeURIComponent(filePath)}`,
      session.accessToken
    );
    return { ok: true as const, file };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load repository file",
    };
  }
}

export async function importGitHubRepoDocsAction(
  repositoryId: string,
  paths?: string[]
) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{ importedCount: number; titles: string[] }>(
      `/github/repos/${repositoryId}/import-docs`,
      { paths },
      session.accessToken
    );
    revalidatePath("/documentation");
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to import repository docs",
    };
  }
}

export async function dispatchGitHubWorkflowAction(
  repositoryId: string,
  workflowId: number | string,
  ref: string,
  inputs?: Record<string, string>
) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      dispatched: boolean;
      workflowId: string;
      ref: string;
      fullName: string;
    }>(
      `/github/repos/${repositoryId}/workflows/${workflowId}/dispatch`,
      { ref, inputs },
      session.accessToken
    );
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to dispatch GitHub workflow",
    };
  }
}

export async function rerunGitHubWorkflowRunAction(
  repositoryId: string,
  githubRunId: string,
  failedOnly = false
) {
  try {
    const session = await requirePermission("module:write");
    const suffix = failedOnly ? "rerun-failed" : "rerun";
    const res = await apiPost<{
      rerun: boolean;
      failedOnly: boolean;
      githubRunId: string;
      fullName: string;
    }>(
      `/github/repos/${repositoryId}/runs/${githubRunId}/${suffix}`,
      {},
      session.accessToken
    );
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to re-run workflow",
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

export async function discoverAzureProjectsAction(input: {
  organization: string;
  pat?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      organization: string;
      projects: DiscoveredAzureProject[];
    }>("/azure-devops/discover", input, session.accessToken);
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to discover Azure DevOps projects",
    };
  }
}

export interface AzureImportJobState {
  jobId: string;
  organization: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  totalProjects: number;
  completedProjects: number;
  currentProject: string | null;
  totalWorkItemsSynced: number;
  results: {
    azureProject: string;
    projectCode: string;
    syncedCount: number;
    reposCount: number;
    pipelinesCount: number;
  }[];
  error: string | null;
}

export async function importAllAzureProjectsAction(input: {
  organization: string;
  pat?: string | null;
  projectNames?: string[];
}) {
  try {
    const session = await requirePermission("module:write");
    const job = await apiPost<AzureImportJobState>(
      "/azure-devops/import-all",
      input,
      session.accessToken
    );

    return { ok: true as const, job };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to start Azure DevOps import",
    };
  }
}

export async function getAzureImportJobStatusAction(jobId: string) {
  try {
    const session = await requireAuthSession();
    const job = await apiGet<AzureImportJobState>(
      `/azure-devops/import-jobs/${encodeURIComponent(jobId)}`,
      session.accessToken
    );
    if (job.status === "COMPLETED") {
      revalidatePath("/dashboard");
      revalidatePath("/projects");
      revalidatePath("/azure-devops");
      revalidatePath("/documentation");
    }
    return { ok: true as const, job };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to check import status",
    };
  }
}

export async function connectAndSyncAzureDevOpsAction(input: {
  projectId?: string | null;
  autoCreateProject?: boolean;
  organization: string;
  azureProject: string;
  pat?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      syncedCount: number;
      reposCount?: number;
      pipelinesCount?: number;
      iterationsCount?: number;
      projectCode?: string;
      projectName?: string;
      message: string | null;
    }>("/azure-devops/connect", input, session.accessToken);

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/azure-devops");
    revalidatePath("/documentation");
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
    revalidatePath("/dashboard");
    revalidatePath("/azure-devops");
    revalidatePath("/projects");
    revalidatePath("/documentation");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove connection",
    };
  }
}

export async function linkAiContextAction(input: {
  projectId: string;
  repositoryId?: string | null;
  repositoryIds?: string[];
  azureConnectionId?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      linked: boolean;
      projectId: string;
      projectCode: string;
      projectName: string;
      linkedReposCount?: number;
    }>("/ai/link-context", input, session.accessToken);
    revalidatePath("/ai");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/azure-devops");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to link repository and Azure project",
    };
  }
}

export async function generateAiTicketsAction(input: {
  requirement: string;
  projectId?: string | null;
  repositoryId?: string | null;
  repositoryIds?: string[];
  azureConnectionId?: string | null;
  includeCodeContext?: boolean;
  includeDocsContext?: boolean;
  includeAzureContext?: boolean;
  ticketGranularity?: "balanced" | "detailed" | "high_level";
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<GenerateTicketsResponse>(
      "/ai/generate-tickets",
      input,
      session.accessToken
    );
    return { ok: true as const, data: res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to generate tickets",
    };
  }
}

export interface GeneratedMomResponse {
  model: string;
  projectId: string | null;
  projectName: string | null;
  subject: string;
  meetingTitle: string;
  attendees: string[];
  executiveSummary: string;
  discussionPoints: string[];
  decisions: string[];
  actionItems: Array<{ owner: string; task: string; dueDate: string }>;
  risksAndBlockers: string[];
  markdownBody: string;
}

export async function generateAiMomAction(input: {
  transcript: string;
  projectId?: string | null;
  meetingTitle?: string | null;
  meetingDate?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<GeneratedMomResponse>(
      "/ai/generate-mom",
      input,
      session.accessToken
    );
    return { ok: true as const, data: res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to generate MOM from transcript",
    };
  }
}
