import { apiGet } from "@/lib/api-client";
import { requireAuthSession } from "@/lib/session";

export type QaTestType =
  | "UNIT"
  | "INTEGRATION"
  | "API"
  | "E2E"
  | "UI"
  | "MOBILE"
  | "PERFORMANCE"
  | "SECURITY"
  | "MANUAL"
  | "CODE_QUALITY";

export type QaExecutionStatus =
  | "PENDING"
  | "RUNNING"
  | "PASSED"
  | "FAILED"
  | "BLOCKED"
  | "SKIPPED";

export interface QaProjectOption {
  id: string;
  code: string;
  name: string;
  repositories: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    projectId: string;
    branches?: Array<{ name: string; isDefault: boolean }>;
    testProfile?: {
      frameworks: string[];
      ciWorkflows: string[];
      packageManager: string | null;
    } | null;
  }>;
  azureConnection: { id: string; azureProject: string } | null;
}

export type DiscoveredTestModifier =
  | "NORMAL"
  | "SKIPPED"
  | "FOCUSED"
  | "TODO"
  | "DISABLED";

export interface DiscoveredTestItem {
  id: string;
  versionId: string;
  externalKey: string;
  projectId?: string;
  repositoryId?: string;
  repository?: {
    id: string;
    fullName: string;
    defaultBranch: string;
  };
  title: string;
  suitePath: string[];
  fullTitle: string;
  filePath: string;
  lineNumber: number | null;
  endLine: number | null;
  framework: string;
  frameworkConfidence: string;
  testCategory: QaTestType;
  modifier: DiscoveredTestModifier;
  isParameterized: boolean;
  branch: string;
  commitSha: string;
  discoveredAt: string;
  latestResult?: {
    status: QaExecutionStatus;
    durationMs: number | null;
    executedAt: string;
  } | null;
}

export interface CiJobItem {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
  htmlUrl: string;
  steps: Array<{
    number: number;
    name: string;
    status: string;
    conclusion: string | null;
  }>;
}

export interface CiArtifactItem {
  id: number;
  name: string;
  sizeInBytes: number;
  expired: boolean;
  status: string;
  parsedTests: number;
}

export interface QaTestResultItem {
  id: string;
  testTitle?: string | null;
  testFilePath?: string | null;
  suiteName?: string | null;
  durationMs?: number | null;
  failureClusterKey?: string | null;
  status: QaExecutionStatus;
  notes: string | null;
  errorMessage: string | null;
  stackTrace: string | null;
  evidenceUrls: string[];
  aiFailureAnalysis: string | null;
  suspectedFiles: string[];
  externalIssueUrl?: string | null;
  externalIssueLabel?: string | null;
}

export interface QaTestRunItem {
  id: string;
  name: string;
  scopeType: string;
  scopeRef: string | null;
  status: QaExecutionStatus;
  executionStatus?: string | null;
  resultStatus?: string | null;
  reportProcessingStatus?: string | null;
  branch: string | null;
  commitSha: string | null;
  environment: string | null;
  workflowId: string | null;
  githubRunId: string | null;
  githubRunUrl: string | null;
  totalCount: number;
  passedCount: number;
  failedCount: number;
  blockedCount: number;
  skippedCount: number;
  errorCount?: number;
  durationMs: number | null;
  logsSummary: string | null;
  jobsJson?: CiJobItem[] | null;
  artifactsJson?: CiArtifactItem[] | null;
  startedAt: string;
  completedAt: string | null;
  project?: { id: string; code: string; name: string };
  repository?: { id: string; fullName: string } | null;
  release?: { id: string; name: string; version: string } | null;
  triggeredBy?: { id: string; name: string } | null;
  results: QaTestResultItem[];
}

export interface RecentWorkflowRunItem {
  id: string;
  githubRunId: string;
  name: string;
  branch: string | null;
  commitSha: string | null;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  runNumber: number | null;
  startedAt: string | null;
  repositoryId: string;
  repository: {
    id: string;
    fullName: string;
    projectId: string;
    project: { id: string; code: string; name: string };
  };
}

export interface AiTestGapSuggestion {
  title: string;
  rationale: string;
  testCategory: "UNIT" | "INTEGRATION" | "API" | "E2E" | "SECURITY";
  framework: string;
  targetFilePath: string;
  codeSnippet: string;
}

export interface QaWorkspaceResponse {
  projects: QaProjectOption[];
  workItems: Array<{
    id: string;
    externalId: number;
    title: string;
    workItemType: string;
    state: string;
    projectId: string;
  }>;
  runs: QaTestRunItem[];
  recentWorkflowRuns: RecentWorkflowRunItem[];
  discoveredTests: DiscoveredTestItem[];
  metrics: {
    totalDiscoveredTests: number;
    discoveredSkippedCount: number;
    discoveredFocusedCount: number;
    totalCiRuns: number;
    failingRuns: number;
    passedCiResults: number;
    failedCiResults: number;
    executedCiResults: number;
    ciPassRate: number;
  };
}

export async function getQaWorkspaceData(
  projectId?: string,
): Promise<QaWorkspaceResponse> {
  const session = await requireAuthSession();
  const suffix = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
  return apiGet<QaWorkspaceResponse>(`/qa${suffix}`, session.accessToken);
}
