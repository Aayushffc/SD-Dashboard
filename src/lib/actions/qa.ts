"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type {
  QaAutomationStatus,
  QaDefectStatus,
  QaExecutionStatus,
  QaSeverity,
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

export async function createQaSuiteAction(input: {
  projectId: string;
  name: string;
  description?: string | null;
  suiteType?: QaTestType;
  moduleId?: string | null;
  repositoryId?: string | null;
  testCaseIds?: string[];
}) {
  try {
    const session = await requirePermission("qa:write");
    const suite = await apiPost<{ id: string; code: string; name: string }>(
      "/qa/suites",
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, suite };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create test suite",
    };
  }
}

export async function deleteQaSuiteAction(suiteId: string) {
  try {
    const session = await requirePermission("qa:approve");
    await apiDelete(`/qa/suites/${suiteId}`, session.accessToken);
    revalidatePath("/qa");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete test suite",
    };
  }
}

export async function createQaTestCaseAction(input: {
  projectId: string;
  title: string;
  description?: string | null;
  preconditions?: string[];
  steps?: Array<{ step: string; expected: string }>;
  expectedResult: string;
  testData?: string | null;
  priority?: QaSeverity;
  severity?: QaSeverity;
  testType?: QaTestType;
  automationStatus?: QaAutomationStatus;
  framework?: string | null;
  automatedFilePath?: string | null;
  versionTag?: string | null;
  branchName?: string | null;
  pullRequestNumber?: number | null;
  moduleId?: string | null;
  repositoryId?: string | null;
  azureWorkItemId?: string | null;
  suiteIds?: string[];
}) {
  try {
    const session = await requirePermission("qa:write");
    const testCase = await apiPost<{ id: string; code: string; title: string }>(
      "/qa/cases",
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, testCase };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create test case",
    };
  }
}

export async function deleteQaTestCaseAction(caseId: string) {
  try {
    const session = await requirePermission("qa:approve");
    await apiDelete(`/qa/cases/${caseId}`, session.accessToken);
    revalidatePath("/qa");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete test case",
    };
  }
}

export async function generateAiTestPlanAction(input: {
  projectId: string;
  moduleId?: string | null;
  repositoryId?: string | null;
  azureWorkItemId?: string | null;
  pullRequestNumber?: number | null;
  suiteId?: string | null;
  suiteName?: string;
  prompt?: string;
  targetTypes?: QaTestType[];
}) {
  try {
    const session = await requirePermission("qa:write");
    const res = await apiPost<{
      createdCount: number;
      suiteId: string | null;
    }>("/qa/ai-plan", input, session.accessToken);
    revalidatePath("/qa");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to generate AI test plan",
    };
  }
}

export async function recordManualQaRunAction(input: {
  projectId: string;
  name?: string;
  scopeType?: "CASE" | "SUITE" | "MODULE" | "TICKET" | "PR" | "REGRESSION";
  scopeRef?: string | null;
  suiteId?: string | null;
  repositoryId?: string | null;
  releaseId?: string | null;
  branch?: string | null;
  environment?: string | null;
  results: Array<{
    testCaseId: string;
    status: QaExecutionStatus;
    notes?: string | null;
    errorMessage?: string | null;
    stackTrace?: string | null;
    evidenceUrls?: string[];
  }>;
}) {
  try {
    const session = await requirePermission("qa:write");
    const run = await apiPost<{ id: string; status: QaExecutionStatus }>(
      "/qa/runs/manual",
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, run };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to save manual QA execution",
    };
  }
}

export async function triggerCiQaRunAction(input: {
  projectId: string;
  repositoryId: string;
  workflowId: string | number;
  ref: string;
  name?: string;
  suiteId?: string | null;
  releaseId?: string | null;
  scopeType?: "CASE" | "SUITE" | "MODULE" | "TICKET" | "PR" | "REGRESSION";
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
    const run = await apiPost<{ id: string; status: QaExecutionStatus }>(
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

export async function createQaDefectAction(input: {
  projectId: string;
  title: string;
  description: string;
  severity?: QaSeverity;
  status?: QaDefectStatus;
  reproductionSteps?: string | null;
  stackTrace?: string | null;
  moduleId?: string | null;
  testCaseId?: string | null;
  runId?: string | null;
  repositoryId?: string | null;
}) {
  try {
    const session = await requirePermission("qa:write");
    const defect = await apiPost<{ id: string; code: string }>(
      "/qa/defects",
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, defect };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to log QA defect",
    };
  }
}

export async function updateQaDefectAction(
  defectId: string,
  input: { status?: QaDefectStatus; severity?: QaSeverity },
) {
  try {
    const session = await requirePermission("qa:write");
    const defect = await apiPatch<{ id: string; status: QaDefectStatus }>(
      `/qa/defects/${defectId}`,
      input,
      session.accessToken,
    );
    revalidatePath("/qa");
    return { ok: true as const, defect };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update defect",
    };
  }
}

export async function pushQaDefectAction(
  defectId: string,
  target: "AZURE_DEVOPS" | "GITHUB",
) {
  try {
    const session = await requirePermission("qa:write");
    const defect = await apiPost<{
      id: string;
      azureWorkItemId: number | null;
      githubIssueNumber: number | null;
    }>(`/qa/defects/${defectId}/push`, { target }, session.accessToken);
    revalidatePath("/qa");
    return { ok: true as const, defect };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to push defect to external tracker",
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
