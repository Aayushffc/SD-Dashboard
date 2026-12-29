"use server";

import { revalidatePath } from "next/cache";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { requireAuthSession, requirePermission } from "@/lib/session";
import type {
  AiTestGapSuggestion,
  QaExecutionStatus,
  QaTestRunItem,
  QaTestType,
} from "@/lib/services/qa";

export async function updateQaTestProfileAction(
  repositoryId: string,
  input: {
    languages?: string[];
    frameworks?: string[];
    packageManager?: string | null;
    runtimeVersions?: string | null;
    testCommands?: Record<string, string>;
    requiredServices?: string[];
    setupInstructions?: string | null;
    cleanupInstructions?: string | null;
    knownLimitations?: string | null;
    isVerified?: boolean;
  },
) {
  try {
    const session = await requirePermission("qa:write");
    const profile = await apiPatch<{ id: string; isVerified: boolean }>(
      `/qa/profiles/${repositoryId}`,
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    revalidatePath("/projects");
    return { ok: true as const, profile };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update repository test profile",
    };
  }
}

export async function generateAiTestPlanAction(input: {
  projectId: string;
  repositoryId?: string | null;
  azureWorkItemId?: string | null;
  pullRequestNumber?: number | null;
  prompt?: string;
  targetTypes?: QaTestType[];
}) {
  try {
    const session = await requirePermission("qa:write");
    const res = await apiPost<{
      framework: string;
      discoveredCount: number;
      contextFiles: string[];
      suggestions: AiTestGapSuggestion[];
    }>("/qa/ai-plan", input, session.accessToken);
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to analyze test gaps",
    };
  }
}

export async function triggerCiQaRunAction(input: {
  projectId: string;
  repositoryId: string;
  workflowId: string | number;
  ref: string;
  name?: string;
  releaseId?: string | null;
  scopeType?: "PR" | "RELEASE" | "REGRESSION" | "SMOKE";
  scopeRef?: string | null;
  environment?: string | null;
}) {
  try {
    const session = await requirePermission("qa:write");
    const run = await apiPost<{ id: string; status: QaExecutionStatus }>(
      "/qa/runs/ci",
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, run };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to trigger CI test workflow",
    };
  }
}

export async function syncCiQaRunAction(runId: string) {
  try {
    const session = await requirePermission("qa:write");
    const run = await apiPost<QaTestRunItem>(
      `/qa/runs/${runId}/sync`,
      {},
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, run };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync CI run status",
    };
  }
}

export async function syncRepositoryCiRunsAction(repositoryId: string) {
  try {
    const session = await requirePermission("qa:write");
    const res = await apiPost<{ syncedCount: number }>(
      `/qa/repositories/${repositoryId}/ci-runs/sync`,
      {},
      session.accessToken,
    );
    revalidatePath("/qa");
    revalidatePath("/projects", "layout");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync repository CI runs",
    };
  }
}

export async function detectRepositoryTestsAction(repositoryId: string) {
  try {
    const session = await requirePermission("qa:write");
    const res = await apiPost<{
      repositoryId: string;
      fullName: string;
      branch: string;
      testFilesCount: number;
      discoveredCount: number;
      frameworks: string[];
    }>(`/qa/repositories/${repositoryId}/detect-tests`, {}, session.accessToken);
    revalidatePath("/qa");
    revalidatePath("/projects", "layout");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to detect repository tests",
    };
  }
}

export async function fetchGithubCiRunResultsAction(
  repositoryId: string,
  githubRunId: string,
) {
  try {
    const session = await requireAuthSession();
    const res = await apiGet<{ ingested: boolean; run: QaTestRunItem }>(
      `/qa/repositories/${repositoryId}/ci-runs/${encodeURIComponent(githubRunId)}/results`,
      session.accessToken,
    );
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load CI run results",
    };
  }
}

export async function ingestGithubCiRunResultsAction(
  repositoryId: string,
  githubRunId: string,
) {
  try {
    const session = await requirePermission("qa:write");
    const run = await apiPost<QaTestRunItem>(
      `/qa/repositories/${repositoryId}/ci-runs/${encodeURIComponent(githubRunId)}/ingest`,
      {},
      session.accessToken,
    );
    revalidatePath("/qa");
    revalidatePath("/projects", "layout");
    return { ok: true as const, run };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync CI test results",
    };
  }
}

export async function createIssueFromCiResultAction(
  resultId: string,
  target: "AZURE_DEVOPS" | "GITHUB",
) {
  try {
    const session = await requirePermission("qa:write");
    const result = await apiPost<{
      id: string;
      externalIssueUrl: string | null;
      externalIssueLabel: string | null;
    }>(`/qa/results/${resultId}/create-issue`, { target }, session.accessToken);
    revalidatePath("/qa");
    revalidatePath("/projects", "layout");
    return { ok: true as const, result };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create tracker issue",
    };
  }
}

export async function updateReleaseQaSignOffAction(
  releaseId: string,
  input: {
    qaSignOffStatus: "NOT_REQUESTED" | "PENDING" | "PASSED" | "FAILED";
    qaSummary?: string | null;
  },
) {
  try {
    const session = await requirePermission("qa:approve");
    const release = await apiPatch<{ id: string; qaSignOffStatus: string }>(
      `/qa/releases/${releaseId}/sign-off`,
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    revalidatePath("/releases");
    return { ok: true as const, release };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update release QA sign-off",
    };
  }
}
