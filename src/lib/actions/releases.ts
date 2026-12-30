"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { requireAuthSession } from "@/lib/session";
import type {
  GitHubReleasesResponse,
  LatestMergedPrResponse,
  ProjectReleaseEnvironment,
  ProjectReleaseStatus,
  ProjectReleaseType,
  ReleaseChangeCategory,
  ReleaseDetailRecord,
  ReleaseNoteAudience,
  ReleaseNoteVisibility,
  ReleaseSummaryItem,
  RepositoryRefsResponse,
} from "@/lib/services/releases";

export interface ReleaseActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

function toMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Unexpected error";
}

export async function createReleaseAction(input: {
  projectId: string;
  name: string;
  version: string;
  releaseType: ProjectReleaseType;
  environment: ProjectReleaseEnvironment;
  repositoryId?: string | null;
  sourceBranch?: string | null;
  previousVersion?: string | null;
  targetTag?: string | null;
  plannedDate?: string | null;
  autoCollect?: boolean;
}): Promise<ReleaseActionResult<{ id: string }>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<{ id: string }>("/releases", input, session.accessToken);
    revalidatePath("/releases");
    revalidatePath(`/projects/${input.projectId}`);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function createReleaseFromPrAction(input: {
  repositoryId: string;
  branch: string;
  prNumber?: number | null;
  prNumbers?: number[];
  commitShas?: string[];
  generateNotesNow?: boolean;
  version?: string | null;
  name?: string | null;
  environment?: ProjectReleaseEnvironment | null;
}): Promise<ReleaseActionResult<{ id: string }>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<{ id: string }>("/releases/from-pr", input, session.accessToken);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function collectPrsIntoReleaseAction(
  releaseId: string,
  input: {
    branch?: string;
    prNumbers: number[];
    commitShas: string[];
  },
): Promise<ReleaseActionResult<{ addedCount: number }>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<{ addedCount: number }>(
      `/releases/${releaseId}/collect-prs`,
      input,
      session.accessToken,
    );
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateReleaseAction(
  id: string,
  input: {
    name?: string;
    version?: string;
    status?: ProjectReleaseStatus;
    deploymentStatus?: "NOT_DEPLOYED" | "DEPLOYING" | "DEPLOYED" | "FAILED";
    qaSignOffStatus?: "NOT_REQUESTED" | "PENDING" | "PASSED" | "FAILED";
    qaSummary?: string | null;
    environment?: ProjectReleaseEnvironment;
    releaseType?: ProjectReleaseType;
    buildNumber?: string | null;
    deploymentUrl?: string | null;
    sourceBranch?: string | null;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(`/releases/${id}`, input, session.accessToken);
    revalidatePath(`/releases/${id}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteReleaseAction(id: string): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/releases/${id}`, session.accessToken);
    revalidatePath("/releases");
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function collectChangesAction(
  id: string,
  input: {
    baseRef?: string | null;
    headRef?: string | null;
    includeGitHub?: boolean;
    includeAzure?: boolean;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/releases/${id}/collect-changes`, input, session.accessToken);
    revalidatePath(`/releases/${id}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function addManualChangeAction(
  releaseId: string,
  input: {
    title: string;
    description?: string | null;
    category: ReleaseChangeCategory;
    visibility: ReleaseNoteVisibility;
    externalRef?: string | null;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/releases/${releaseId}/changes`, input, session.accessToken);
    revalidatePath(`/releases/${releaseId}`);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateChangeAction(
  releaseId: string,
  changeId: string,
  input: {
    category?: ReleaseChangeCategory;
    visibility?: ReleaseNoteVisibility;
    isExcluded?: boolean;
    title?: string;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(
      `/releases/${releaseId}/changes/${changeId}`,
      input,
      session.accessToken,
    );
    revalidatePath(`/releases/${releaseId}`);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteChangeAction(
  releaseId: string,
  changeId: string,
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/releases/${releaseId}/changes/${changeId}`, session.accessToken);
    revalidatePath(`/releases/${releaseId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function generateReleaseNotesAction(
  releaseId: string,
  input: {
    audience: ReleaseNoteAudience;
    templateId?: string | null;
    customInstructions?: string | null;
  },
): Promise<ReleaseActionResult<ReleaseDetailRecord>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<ReleaseDetailRecord>(
      `/releases/${releaseId}/generate-notes`,
      input,
      session.accessToken,
    );
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateReleaseNoteAction(
  releaseId: string,
  noteId: string,
  input: {
    title?: string;
    summary?: string;
    markdownContent: string;
    visibility?: ReleaseNoteVisibility;
    changeSummary?: string | null;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(
      `/releases/${releaseId}/notes/${noteId}`,
      input,
      session.accessToken,
    );
    revalidatePath(`/releases/${releaseId}`);
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function submitReleaseReviewAction(
  releaseId: string,
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/releases/${releaseId}/submit-review`, {}, session.accessToken);
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function decideReleaseApprovalAction(
  releaseId: string,
  input: {
    decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";
    comment?: string | null;
    noteId?: string | null;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/releases/${releaseId}/approve`, input, session.accessToken);
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function publishReleaseAction(
  releaseId: string,
  input: {
    audience: ReleaseNoteAudience;
    publishToChangelog: boolean;
    publishToGitHub: boolean;
    githubDraft?: boolean;
    githubPrerelease?: boolean;
    destinationIds: string[];
    forceRepublish?: boolean;
    scheduledFor?: string | null;
    timezone?: string;
  },
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/releases/${releaseId}/publish`, input, session.accessToken);
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function retryPublicationAction(
  releaseId: string,
  publicationId: string,
): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(
      `/releases/${releaseId}/publications/${publicationId}/retry`,
      {},
      session.accessToken,
    );
    revalidatePath(`/releases/${releaseId}`);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function searchChangelogAction(params: {
  q?: string;
  projectId?: string;
  environment?: string;
}): Promise<ReleaseActionResult<ReleaseSummaryItem[]>> {
  try {
    const session = await requireAuthSession();
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.projectId && params.projectId !== "ALL") qs.set("projectId", params.projectId);
    if (params.environment && params.environment !== "ALL") {
      qs.set("environment", params.environment);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiGet<ReleaseSummaryItem[]>(
      `/releases/changelog${suffix}`,
      session.accessToken,
    );
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function createReleaseTemplateAction(input: {
  name: string;
  description?: string | null;
  releaseType?: ProjectReleaseType | null;
  defaultAudience: ReleaseNoteAudience;
  templateBody: string;
  requireApproval: boolean;
  projectId?: string | null;
}): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/releases/templates", input, session.accessToken);
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteReleaseTemplateAction(id: string): Promise<ReleaseActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/releases/templates/${id}`, session.accessToken);
    revalidatePath("/releases");
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateRepoAutomationAction(
  repoId: string,
  input: {
    autoReleaseOnPush: boolean;
    autoReleaseBranches: string[];
    autoPublishToGitHub?: boolean;
    autoReleaseNotify?: boolean;
    autoReleaseDestinationIds?: string[];
  },
): Promise<ReleaseActionResult<{ webhookNotice?: string | null }>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch<{ webhookNotice?: string | null }>(
      `/releases/repositories/${repoId}/automation`,
      input,
      session.accessToken,
    );
    revalidatePath("/releases");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function fetchRepoRefsAction(
  repoId: string,
): Promise<ReleaseActionResult<RepositoryRefsResponse>> {
  try {
    const session = await requireAuthSession();
    const data = await apiGet<RepositoryRefsResponse>(
      `/releases/repositories/${repoId}/refs`,
      session.accessToken,
    );
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function fetchLatestMergedPrAction(
  repoId: string,
  branch?: string | null,
  prNumber?: number | null,
  page = 1,
): Promise<ReleaseActionResult<LatestMergedPrResponse>> {
  try {
    const session = await requireAuthSession();
    const qs = new URLSearchParams();
    if (branch) qs.set("branch", branch);
    if (prNumber) qs.set("prNumber", String(prNumber));
    if (page > 1) qs.set("page", String(page));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiGet<LatestMergedPrResponse>(
      `/releases/repositories/${repoId}/latest-pr${suffix}`,
      session.accessToken,
    );
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function fetchGitHubReleasesAction(
  repoId: string,
  page = 1,
): Promise<ReleaseActionResult<GitHubReleasesResponse>> {
  try {
    const session = await requireAuthSession();
    const data = await apiGet<GitHubReleasesResponse>(
      `/releases/repositories/${repoId}/github-releases?page=${page}`,
      session.accessToken,
    );
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function syncGitHubReleasesToDashboardAction(repoId: string): Promise<
  ReleaseActionResult<{
    repositoryId: string;
    fullName: string;
    syncedCount: number;
  }>
> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<{
      repositoryId: string;
      fullName: string;
      syncedCount: number;
    }>(`/releases/repositories/${repoId}/sync-github`, {}, session.accessToken);
    revalidatePath("/releases");
    revalidatePath("/projects");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}
