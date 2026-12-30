"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api-client";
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
    const project = await apiPost<{ id: string; code: string; name: string }>(
      "/projects",
      input,
      session.accessToken
    );
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    return { ok: true as const, project };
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
    revalidatePath("/projects", "layout");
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

export async function getGitHubOAuthUrlAction(returnTo?: string) {
  try {
    const session = await requirePermission("integration:write");
    const suffix = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    const res = await apiGet<{ url: string }>(`/github/oauth/url${suffix}`, session.accessToken);
    return { ok: true as const, url: res.url };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to start GitHub OAuth",
    };
  }
}

export async function removeGitHubAccountAction(accountId: string) {
  try {
    const session = await requirePermission("integration:write");
    await apiDelete(
      `/github/accounts/${encodeURIComponent(accountId)}`,
      session.accessToken
    );
    revalidatePath("/projects");
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove GitHub account",
    };
  }
}

export async function getAzureOAuthUrlAction(returnTo?: string) {
  try {
    const session = await requirePermission("integration:write");
    const suffix = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    const res = await apiGet<{ url: string }>(
      `/azure-devops/oauth/url${suffix}`,
      session.accessToken
    );
    return { ok: true as const, url: res.url };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to start Azure OAuth",
    };
  }
}

export async function removeAzureAccountAction(accountId: string) {
  try {
    const session = await requirePermission("integration:write");
    await apiDelete(
      `/azure-devops/accounts/${encodeURIComponent(accountId)}`,
      session.accessToken
    );
    revalidatePath("/projects");
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove Azure account",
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
  accountId?: string | null;
  accountUsername?: string | null;
  accountKind?: "oauth" | "pat" | "env" | null;
  accountIds?: string[];
}

export async function fetchAvailableGitHubReposAction(accountId?: string | null) {
  try {
    const session = await requirePermission("integration:write");
    const suffix = accountId ? `?accountId=${encodeURIComponent(accountId)}` : "";
    const repos = await apiGet<AccessibleGitHubRepo[]>(
      `/github/available-repos${suffix}`,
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
  RequirementTypeKey,
  TicketTaskBlueprint,
  TicketTemplateDefinition,
} from "@/lib/services/operations";

export async function saveGitHubPatAction(token: string) {
  try {
    const session = await requirePermission("integration:write");
    const res = await apiPost<{ saved: boolean; githubUsername: string }>(
      "/github/pat",
      { token },
      session.accessToken
    );
    revalidatePath("/projects");
    revalidatePath("/settings");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save GitHub PAT",
    };
  }
}

export async function connectAndSyncGitHubRepoAction(input: {
  repoInput: string;
  projectId: string;
  accountId?: string | null;
  token?: string | null;
  importReadmeToDocs?: boolean;
}) {
  try {
    const session = await requirePermission("integration:write");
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
    revalidatePath(`/projects/${input.projectId}`);
    revalidatePath("/releases");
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
    const session = await requirePermission("integration:write");
    const res = await apiPost<{
      fullName: string;
      runsCount: number;
      prsCount: number;
      docsImportedCount?: number;
      indexingQueued?: boolean;
    }>(
      `/github/repos/${repositoryId}/sync`,
      { token: optionalToken ?? null },
      session.accessToken
    );

    revalidatePath("/dashboard");
    revalidatePath("/projects", "layout");
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync repository",
    };
  }
}

export async function fetchRepoSyncStatusAction(repositoryId: string) {
  try {
    const session = await requireAuthSession();
    const res = await apiGet<{
      status: "idle" | "syncing" | "completed" | "failed";
      stage: number;
      totalStages: number;
      stageLabel: string;
      detail: string | null;
      processedFiles: number;
      totalFiles: number;
      discoveredTests: number;
      error: string | null;
      startedAt: string | null;
      completedAt: string | null;
    }>(
      `/github/repos/${encodeURIComponent(repositoryId)}/sync-status`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to fetch repository sync status",
    };
  }
}

export async function fetchRepoPullRequestsAction(
  repositoryId: string,
  page = 1,
  state: "all" | "open" | "closed" = "all",
) {
  try {
    const session = await requireAuthSession();
    const res = await apiGet<{
      repositoryId: string;
      fullName: string;
      page: number;
      hasMore: boolean;
      pullRequests: Array<{
        id: string;
        prNumber: number;
        title: string;
        state: string;
        author: string | null;
        sourceBranch: string | null;
        targetBranch: string | null;
        htmlUrl: string;
        changedFilesCount: number;
        mergedAt: string | null;
        createdAt: string | null;
        updatedAt: string;
      }>;
    }>(
      `/github/repos/${repositoryId}/pulls?page=${page}&state=${state}`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load pull requests",
    };
  }
}

export async function fetchRepoCommitsAction(
  repositoryId: string,
  page = 1,
  branch?: string,
) {
  try {
    const session = await requireAuthSession();
    const qs = new URLSearchParams({ page: String(page) });
    if (branch?.trim()) {
      qs.set("branch", branch.trim());
    }
    const res = await apiGet<{
      repositoryId: string;
      fullName: string;
      branch: string;
      page: number;
      hasMore: boolean;
      commits: Array<{
        id: string;
        sha: string;
        message: string;
        author: string | null;
        branch: string | null;
        htmlUrl: string;
        committedAt: string | null;
      }>;
    }>(
      `/github/repos/${repositoryId}/commits?${qs.toString()}`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load commits",
    };
  }
}

export async function fetchRepoWorkflowRunsAction(
  repositoryId: string,
  page = 1,
  perPage = 15,
) {
  try {
    const session = await requireAuthSession();
    const qs = new URLSearchParams({
      page: String(page),
      perPage: String(perPage),
    });
    const res = await apiGet<{
      repositoryId: string;
      fullName: string;
      page: number;
      perPage: number;
      hasMore: boolean;
      workflowRuns: Array<{
        id: string;
        repositoryId: string;
        githubRunId: string;
        name: string;
        branch: string | null;
        commitSha: string | null;
        event: string | null;
        status: string;
        conclusion: string | null;
        htmlUrl: string;
        runNumber: number | null;
        startedAt: string | null;
      }>;
    }>(
      `/github/repos/${repositoryId}/runs?${qs.toString()}`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load workflow runs",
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
    const session = await requirePermission("integration:write");
    const res = await apiPost<{ importedCount: number; titles: string[] }>(
      `/github/repos/${repositoryId}/import-docs`,
      { paths },
      session.accessToken
    );
    revalidatePath("/projects", "layout");
    revalidatePath("/github");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to import repository docs",
    };
  }
}

export async function searchProjectRepoContextAction(
  projectId: string,
  query: string,
  repoIds?: string[]
) {
  try {
    const session = await requireAuthSession();
    const params = new URLSearchParams({ q: query });
    if (repoIds && repoIds.length > 0) {
      params.set("repoIds", repoIds.join(","));
    }
    const hits = await apiGet<
      import("@/lib/services/operations").RepoSemanticSearchHit[]
    >(`/github/projects/${projectId}/search?${params.toString()}`, session.accessToken);
    return { ok: true as const, hits };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to search project repository context",
    };
  }
}

export async function registerGitHubWebhookAction(
  repositoryId: string,
  webhookBaseUrl?: string | null
) {
  try {
    const session = await requirePermission("integration:write");
    const res = await apiPost<{
      registered: boolean;
      webhookId: number | null;
      webhookUrl: string;
    }>(
      `/github/repos/${repositoryId}/webhook`,
      webhookBaseUrl ? { webhookBaseUrl } : {},
      session.accessToken
    );
    revalidatePath("/projects", "layout");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to register repository webhook",
    };
  }
}

export async function askRepositoryCodebaseAction(
  repositoryId: string,
  question: string
) {
  try {
    const session = await requireAuthSession();
    const res = await apiPost<
      import("@/lib/services/operations").AskCodebaseResponse
    >(`/github/repos/${repositoryId}/ask`, { question }, session.accessToken);
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to query repository codebase",
    };
  }
}

export async function analyzeRepositoryPrAction(
  repositoryId: string,
  prNumber: number
) {
  try {
    const session = await requirePermission("integration:write");
    const pr = await apiPost<
      import("@/lib/services/operations").RepoPullRequestAnalyzed
    >(`/github/repos/${repositoryId}/prs/${prNumber}/analyze`, {}, session.accessToken);
    revalidatePath("/projects", "layout");
    return { ok: true as const, pr };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to analyze pull request",
    };
  }
}

export async function fetchRepoDocForEditAction(
  repositoryId: string,
  filePath: string
) {
  try {
    const session = await requireAuthSession();
    const doc = await apiGet<
      import("@/lib/services/operations").RepoDocEditResponse
    >(
      `/github/repos/${repositoryId}/docs/edit?path=${encodeURIComponent(filePath)}`,
      session.accessToken
    );
    return { ok: true as const, doc };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load documentation file",
    };
  }
}

export async function proposeRepoDocPrAction(
  repositoryId: string,
  input: {
    filePath: string;
    content: string;
    title?: string;
    summary?: string;
    documentId?: string | null;
  }
) {
  try {
    const session = await requirePermission("documentation:write");
    const res = await apiPost<
      import("@/lib/services/operations").ProposeDocPrResponse
    >(`/github/repos/${repositoryId}/docs/propose-pr`, input, session.accessToken);
    revalidatePath("/projects", "layout");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save or propose documentation PR",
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
    const session = await requirePermission("integration:write");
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
    revalidatePath("/projects", "layout");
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
    const session = await requirePermission("integration:write");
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
    revalidatePath("/projects", "layout");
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
    const session = await requirePermission("integration:write");
    await apiDelete(`/github/repos/${repositoryId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/projects", "layout");
    revalidatePath("/github");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove repository",
    };
  }
}

export type AzureAuthSource = "auto" | "oauth" | "env-pat";

export async function discoverAzureProjectsAction(input: {
  organization: string;
  pat?: string | null;
  authSource?: AzureAuthSource;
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

export interface AzureWorkItemDetail {
  id: string;
  externalId: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo: string | null;
  priority: number | null;
  url: string | null;
  projectId: string;
  projectCode: string;
  projectName: string;
  organization: string | null;
  azureProject: string | null;
  liveSynced: boolean;
  descriptionHtml: string | null;
  acceptanceCriteriaHtml: string | null;
  reproStepsHtml: string | null;
  areaPath: string | null;
  iterationPath: string | null;
  tags: string[];
  reason: string | null;
  createdBy: string | null;
  createdDate: string | null;
  changedDate: string | null;
  commentCount: number | null;
  parentExternalId: number | null;
  liveError: string | null;
}

export async function fetchAzureWorkItemDetailAction(workItemId: string) {
  try {
    const session = await requireAuthSession();
    const detail = await apiGet<AzureWorkItemDetail>(
      `/azure-devops/work-items/${encodeURIComponent(workItemId)}`,
      session.accessToken,
    );
    return { ok: true as const, detail };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load work item details",
    };
  }
}

export async function connectAndSyncAzureDevOpsAction(input: {
  projectId: string;
  organization: string;
  azureProject: string;
  pat?: string | null;
  authSource?: AzureAuthSource;
  background?: boolean;
}) {
  try {
    const session = await requirePermission("module:write");
    const res = await apiPost<{
      queued?: boolean;
      syncedCount: number;
      totalCount?: number;
      reposCount?: number;
      pipelinesCount?: number;
      iterationsCount?: number;
      projectCode?: string;
      projectName?: string;
      message: string | null;
    }>("/azure-devops/connect", input, session.accessToken);

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath(`/projects/${input.projectId}`);
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync Azure DevOps",
    };
  }
}

export async function fetchAzureSyncStatusAction(projectId: string) {
  try {
    const session = await requireAuthSession();
    const res = await apiGet<{
      status: "idle" | "syncing" | "completed" | "failed";
      syncedCount: number;
      totalCount: number;
      error: string | null;
      startedAt: string | null;
      completedAt: string | null;
    }>(
      `/azure-devops/connections/${encodeURIComponent(projectId)}/sync-status`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to check Azure sync status",
    };
  }
}

export async function deleteAzureConnectionAction(connectionId: string) {
  try {
    const session = await requirePermission("module:write");
    await apiDelete(`/azure-devops/connections/${connectionId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/azure-devops");
    revalidatePath("/projects", "layout");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove connection",
    };
  }
}

export interface AiAttachedFileInput {
  name: string;
  mimeType: string;
  content: string;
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
  includeEpic?: boolean;
  includeFeature?: boolean;
  includeUserStory?: boolean;
  ticketGranularity?: "balanced" | "detailed" | "high_level";
  attachedFiles?: AiAttachedFileInput[];
}) {
  try {
    const session = await requirePermission("integration:write");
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

export async function generateTemplateTicketsAction(input: {
  title: string;
  description: string;
  requirementType: RequirementTypeKey;
  priority: number;
  acceptanceCriteria?: string;
  requirementCode?: string;
  projectId?: string | null;
  azureConnectionId?: string | null;
}) {
  try {
    const session = await requirePermission("integration:write");
    const res = await apiPost<GenerateTicketsResponse>(
      "/tickets/generate-template",
      input,
      session.accessToken
    );
    return { ok: true as const, data: res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to generate tickets from template",
    };
  }
}

export async function getTicketTemplatesAction() {
  try {
    const session = await requirePermission("integration:write");
    const templates = await apiGet<TicketTemplateDefinition[]>(
      "/tickets/templates",
      session.accessToken
    );
    return { ok: true as const, templates };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load ticket templates",
    };
  }
}

export async function saveTicketTemplateAction(
  requirementType: RequirementTypeKey,
  tasks: TicketTaskBlueprint[]
) {
  try {
    const session = await requirePermission("integration:write");
    const template = await apiPut<TicketTemplateDefinition>(
      `/tickets/templates/${requirementType}`,
      { tasks },
      session.accessToken
    );
    revalidatePath("/tickets");
    return { ok: true as const, template };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save ticket template",
    };
  }
}

export async function resetTicketTemplateAction(requirementType: RequirementTypeKey) {
  try {
    const session = await requirePermission("integration:write");
    const template = await apiDelete<TicketTemplateDefinition>(
      `/tickets/templates/${requirementType}`,
      session.accessToken
    );
    revalidatePath("/tickets");
    return { ok: true as const, template };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to reset ticket template",
    };
  }
}

export interface PushedAzureTicketInfo {
  ref: string;
  parentRef: string;
  externalId: number;
  parentExternalId: number | null;
  workItemType: string;
  layer: string;
  title: string;
  state: string;
  url: string;
}

export interface PushAiTicketsResponse {
  organization: string;
  azureProject: string;
  projectId: string;
  createdCount: number;
  failedCount: number;
  createdItems: PushedAzureTicketInfo[];
  errors: { ref: string; title: string; error: string }[];
}

export async function pushAiTicketsToAzureAction(input: {
  azureConnectionId: string;
  tickets: {
    ref: string;
    parentRef?: string;
    workItemType: string;
    layer?: string;
    title: string;
    description?: string;
    acceptanceCriteria?: string;
    priority?: number;
    effort?: number | null;
    tags?: string;
    relevantFiles?: string[];
  }[];
}) {
  try {
    const session = await requirePermission("integration:write");
    const res = await apiPost<PushAiTicketsResponse>(
      "/ai/push-azure-tickets",
      input,
      session.accessToken,
      undefined,
      90000
    );
    revalidatePath("/ai");
    revalidatePath("/tickets");
    revalidatePath("/azure-devops");
    revalidatePath("/projects");
    return { ok: true as const, data: res };
  } catch (err) {
    return {
      ok: false as const,
      error:
        err instanceof Error
          ? err.message
          : "Failed to push tickets to Azure DevOps",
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
  attachedFiles?: AiAttachedFileInput[];
}) {
  try {
    const session = await requirePermission("integration:write");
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

export interface ProjectBriefTechRecommendation {
  category: string;
  technology: string;
  status: "requested" | "recommended";
  reason: string;
}

export interface ProjectBriefAnalysisResponse {
  model: string;
  projectId: string | null;
  projectName: string | null;
  projectTitle: string;
  complexity: "Low" | "Medium" | "High";
  summary: string;
  providedTechStack: string[];
  recommendedTechStack: ProjectBriefTechRecommendation[];
  existingInfra: string[];
  openQuestions: string[];
  actionPlan: string[];
  markdownSummary: string;
}

export async function analyzeProjectBriefAction(input: {
  brief: string;
  projectId?: string | null;
  clientContext?: string | null;
  constraints?: string | null;
  attachedFiles?: AiAttachedFileInput[];
}) {
  try {
    const session = await requirePermission("integration:write");
    const res = await apiPost<ProjectBriefAnalysisResponse>(
      "/ai/analyze-project-brief",
      input,
      session.accessToken
    );
    return { ok: true as const, data: res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to analyze project brief",
    };
  }
}
