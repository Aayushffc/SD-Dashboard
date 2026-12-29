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

export type QaAutomationStatus = "MANUAL" | "AUTOMATED" | "PLANNED";
export type QaExecutionStatus =
  | "PENDING"
  | "RUNNING"
  | "PASSED"
  | "FAILED"
  | "BLOCKED"
  | "SKIPPED";
export type QaSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type QaDefectStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "VERIFIED"
  | "WONT_FIX";

export interface QaProjectOption {
  id: string;
  code: string;
  name: string;
  repositories: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    projectId: string;
  }>;
  azureConnection: { id: string; azureProject: string } | null;
}

export interface QaTestProfileItem {
  id: string;
  repositoryId: string;
  projectId: string;
  languages: string[];
  frameworks: string[];
  packageManager: string | null;
  runtimeVersions: string | null;
  scriptsJson: Record<string, string> | null;
  testCommands: Record<string, string> | null;
  testFilesCount: number;
  testDirectories: string[];
  configFiles: string[];
  ciWorkflows: string[];
  envExampleVars: string[];
  requiredServices: string[];
  setupInstructions: string | null;
  cleanupInstructions: string | null;
  testEnvironments: string[];
  reportFormats: string[];
  knownLimitations: string | null;
  isVerified: boolean;
  updatedAt: string;
  repository: {
    id: string;
    fullName: string;
    defaultBranch: string;
    language: string | null;
  };
  project: { id: string; code: string; name: string };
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
  qaMappings: Array<{
    id: string;
    mappingType: string;
    qaTestCase: { id: string; code: string; title: string };
  }>;
}

export interface QaTestCaseItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  preconditions: string[];
  steps: Array<{ step: string; expected: string }>;
  expectedResult: string;
  testData: string | null;
  priority: QaSeverity;
  severity: QaSeverity;
  testType: QaTestType;
  automationStatus: QaAutomationStatus;
  framework: string | null;
  automatedFilePath: string | null;
  versionTag: string | null;
  branchName: string | null;
  pullRequestNumber: number | null;
  lastStatus: QaExecutionStatus;
  lastRunAt: string | null;
  isAiGenerated: boolean;
  projectId: string;
  repositoryId: string | null;
  azureWorkItemId: string | null;
  project: { id: string; code: string; name: string };
  repository: { id: string; fullName: string } | null;
  azureWorkItem: {
    id: string;
    externalId: number;
    title: string;
    state: string;
  } | null;
  suites: Array<{ suiteId: string }>;
  automationMappings?: Array<{
    id: string;
    mappingType: string;
    discoveredTestCase: {
      id: string;
      currentTitle: string;
      currentFilePath: string;
      framework: string;
      testCategory: QaTestType;
      currentModifier: DiscoveredTestModifier;
    };
  }>;
}

export interface QaTestSuiteItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  suiteType: QaTestType;
  projectId: string;
  repositoryId: string | null;
  project: { id: string; code: string; name: string };
  repository: { id: string; fullName: string } | null;
  cases: Array<{
    testCase: {
      id: string;
      code: string;
      title: string;
      testType: QaTestType;
      automationStatus: QaAutomationStatus;
      lastStatus: QaExecutionStatus;
      priority: QaSeverity;
    };
  }>;
  _count: { cases: number; runs: number };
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

export interface QaTestRunItem {
  id: string;
  name: string;
  executionMode: "MANUAL" | "AUTOMATED_CI";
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
  suite?: { id: string; code: string; name: string } | null;
  repository?: { id: string; fullName: string } | null;
  release?: { id: string; name: string; version: string } | null;
  triggeredBy?: { id: string; name: string } | null;
  results: Array<{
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
    testCase: { id: string; code: string; title: string } | null;
  }>;
}

export interface QaDefectItem {
  id: string;
  code: string;
  title: string;
  description: string;
  severity: QaSeverity;
  status: QaDefectStatus;
  reproductionSteps: string | null;
  stackTrace: string | null;
  aiRootCause: string | null;
  suspectedCommits: string[];
  azureWorkItemId: number | null;
  azureWorkItemUrl: string | null;
  githubIssueNumber: number | null;
  githubIssueUrl: string | null;
  createdAt: string;
  project: { id: string; code: string; name: string };
  testCase: { id: string; code: string; title: string } | null;
  repository: { id: string; fullName: string } | null;
  reportedBy: { id: string; name: string } | null;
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
  testProfiles: QaTestProfileItem[];
  suites: QaTestSuiteItem[];
  testCases: QaTestCaseItem[];
  runs: QaTestRunItem[];
  defects: QaDefectItem[];
  discoveredTests?: DiscoveredTestItem[];
  releases: Array<{
    id: string;
    name: string;
    version: string;
    environment: string;
    status: string;
    qaSignOffStatus: string;
    qaSummary: string | null;
    projectId: string;
    project: { id: string; code: string; name: string };
  }>;
  metrics: {
    totalCases: number;
    automatedCases: number;
    executedCases: number;
    passedCases: number;
    failedCases: number;
    passRate: number;
    totalSuites: number;
    openDefects: number;
    criticalDefects: number;
    verifiedProfiles: number;
    totalDiscoveredTests?: number;
    discoveredSkippedCount?: number;
    discoveredFocusedCount?: number;
  };
}

export async function getQaWorkspaceData(
  projectId?: string,
): Promise<QaWorkspaceResponse> {
  const session = await requireAuthSession();
  const suffix = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
  return apiGet<QaWorkspaceResponse>(`/qa${suffix}`, session.accessToken);
}
