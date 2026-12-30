import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { DocumentCategory, ProjectStatus } from '@/lib/domain-types';
import type { DeliveryChannelType } from '@/lib/services/scheduler';
import type {
  ProjectReleaseEnvironment,
  ProjectReleaseStatus,
  ProjectReleaseType,
  ReleaseNoteAudience,
  ReleasePublicationStatus,
  ReleasePublishTarget,
} from '@/lib/services/releases';
import type { DiscoveredTestItem } from '@/lib/services/qa';

export interface GitHubRepoItem {
  id: string;
  fullName: string;
  defaultBranch: string;
  url: string;
  description: string | null;
  isPrivate: boolean;
  starsCount: number;
  openPrCount: number;
  readmeContent: string | null;
  readmeSyncedAt: Date | string | null;
  lastSyncedAt: Date | string | null;
  language?: string | null;
  visibility?: string | null;
  indexedCommitSha?: string | null;
  indexedBranch?: string | null;
  lastIndexedAt?: Date | string | null;
  indexingStatus?: 'IDLE' | 'INDEXING' | 'INDEXED' | 'FAILED';
  docSyncMode?: 'READ_ONLY' | 'LOCAL_ONLY' | 'PR_BASED' | 'RESTRICTED';
  autoReleaseOnPush?: boolean;
  autoReleaseBranches?: string[];
  autoPublishToGitHub?: boolean;
  autoReleaseNotify?: boolean;
  githubWebhookId?: string | null;
  project: { id: string; code: string; name: string } | null;
  _count: {
    workflowRuns: number;
    pullRequests: number;
    releases?: number;
    indexedFiles?: number;
    codeSymbols?: number;
    docSections?: number;
    embeddingChunks?: number;
    branches?: number;
    tags?: number;
    issues?: number;
  };
}

export interface GitHubRunItem {
  id: string;
  githubRunId: string;
  name: string;
  branch: string | null;
  commitSha: string | null;
  event: string | null;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  runNumber: number | null;
  startedAt: Date | string | null;
  repositoryId: string;
  repository?: { fullName: string; projectId: string };
}

export interface GitHubPrItem {
  id: string;
  prNumber: number;
  title: string;
  author: string | null;
  state: string;
  sourceBranch: string | null;
  targetBranch: string | null;
  htmlUrl: string;
  updatedAt: Date | string;
  changedFiles?: string[];
  changedFilesCount?: number;
  reviewCommentsCount?: number;
  repositoryId: string;
  repository?: { fullName: string; projectId: string };
}

export interface AzureConnectionItem {
  id: string;
  organization: string;
  azureProject: string;
  lastSyncedAt: Date | string | null;
  workItemCount: number;
  project: { id: string; code: string; name: string };
}

export interface AzureWorkItemEntry {
  id: string;
  externalId: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo: string | null;
  priority: number | null;
  url: string | null;
  project?: { id: string; code: string; name: string };
}

export interface ProjectItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  techStack: string | null;
  ownerId: string | null;
  owner: { id: string; name: string } | null;
  repositories: {
    id: string;
    fullName: string;
    url: string;
    defaultBranch: string;
    openPrCount: number;
    readmeSyncedAt: Date | string | null;
    _count: { workflowRuns: number; pullRequests: number };
  }[];
  azureConnection: {
    id: string;
    organization: string;
    azureProject: string;
    workItemCount: number;
    lastSyncedAt: Date | string | null;
  } | null;
  destinations?: {
    id: string;
    name: string;
    channelType: DeliveryChannelType;
    isActive: boolean;
  }[];
  _count: {
    azureWorkItems: number;
    documents: number;
    destinations?: number;
    projectReleases?: number;
  };
}

export interface ProjectsWorkspaceResponse {
  projects: ProjectItem[];
  users: { id: string; name: string }[];
}

export interface ProjectDetailResponse {
  project: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    status: ProjectStatus;
    techStack: string | null;
    ownerId: string | null;
    owner: { id: string; name: string; email: string } | null;
    repositories: Array<
      GitHubRepoItem & {
        workflowRuns: GitHubRunItem[];
        pullRequests: GitHubPrItem[];
      }
    >;
    azureConnection: {
      id: string;
      organization: string;
      azureProject: string;
      lastSyncedAt: Date | string | null;
      workItemCount: number;
    } | null;
    azureWorkItems: AzureWorkItemEntry[];
    destinations: Array<{
      id: string;
      name: string;
      description: string | null;
      channelType: DeliveryChannelType;
      isActive: boolean;
      emailRecipients: string[];
      ccRecipients: string[];
      teamsWebhookUrl: string | null;
      teamsTeamName: string | null;
      teamsChannelName: string | null;
    }>;
    projectReleases: Array<{
      id: string;
      name: string;
      version: string;
      releaseType: ProjectReleaseType;
      environment: ProjectReleaseEnvironment;
      status: ProjectReleaseStatus;
      sourceBranch: string | null;
      publishedAt: string | null;
      createdAt: string;
      repository: { id: string; fullName: string; defaultBranch: string } | null;
      notes: Array<{
        id: string;
        audience: ReleaseNoteAudience;
        title: string;
        summary: string;
        markdownContent: string;
        isApproved: boolean;
      }>;
      publications: Array<{
        id: string;
        targetType: ReleasePublishTarget;
        targetName: string;
        status: ReleasePublicationStatus;
        externalUrl: string | null;
        publishedAt: string | null;
      }>;
    }>;
    documents: Array<{
      id: string;
      title: string;
      slug: string;
      category: DocumentCategory;
      content: string;
      version: number;
      updatedAt: string;
      projectId: string | null;
      repositoryId?: string | null;
      filePath?: string | null;
      branch?: string | null;
      project: { id: string; code: string; name: string } | null;
      author: { id: string; name: string } | null;
      repository?: { id: string; fullName: string; defaultBranch: string } | null;
      _count?: { revisions: number };
    }>;
  };
  users: { id: string; name: string }[];
}

export interface DocumentRevisionItem {
  id: string;
  version: number;
  content: string;
  summary: string | null;
  createdAt: string;
  editedBy: { id: string; name: string } | null;
}

export interface DocumentRevisionsResponse {
  documentId: string;
  title: string;
  currentVersion: number;
  repositoryId: string | null;
  filePath: string | null;
  revisions: DocumentRevisionItem[];
}

export interface GitHubConnectedAccount {
  id: string;
  kind: 'oauth' | 'pat';
  username: string;
  scopes: string | null;
  organizations: string[];
  updatedAt: string;
}

export interface GitHubOAuthStatus {
  oauthConfigured: boolean;
  connected: boolean;
  githubUsername: string | null;
  patConfigured?: boolean;
  patUsername?: string | null;
  callbackUrl: string;
  accounts?: GitHubConnectedAccount[];
  organizations?: string[];
}

export interface GitHubWorkflowInputDef {
  name: string;
  description?: string;
  required?: boolean;
  default?: string;
  type?: string;
  options?: string[];
}

export interface GitHubWorkflowDef {
  id: number;
  name: string;
  path: string;
  state: string;
  htmlUrl: string;
  supportsDispatch: boolean;
  inputs: GitHubWorkflowInputDef[];
}

export interface GitHubRepoDetails {
  repository: {
    id: string;
    fullName: string;
    defaultBranch: string;
    url: string;
  };
  workflows: GitHubWorkflowDef[];
  branches: string[];
  docFiles: { path: string; size: number }[];
  workflowFiles: string[];
  techSignals: string[];
}

export interface GitHubRepoIntelligence {
  repository: GitHubRepoItem;
  freshness: {
    indexedCommitSha: string | null;
    remoteHeadSha: string | null;
    isUpToDate: boolean;
  };
  summary: {
    totalFiles: number;
    fileTypes: Record<string, number>;
    symbolsCount: number;
    routesCount: number;
    modelsCount: number;
    testMappingsCount: number;
    docSectionsCount: number;
    outdatedDocsCount: number;
    brokenLinksCount: number;
    embeddedChunksCount: number;
  };
  files: Array<{
    id: string;
    path: string;
    extension: string;
    fileType: string;
    lastCommitSha: string | null;
  }>;
  symbols: Array<{
    id: string;
    filePath: string;
    name: string;
    kind: string;
    signature: string | null;
    routeMethod: string | null;
    routePath: string | null;
    startLine: number;
    endLine: number;
  }>;
  testMappings: Array<{
    testFile: string;
    targetFile: string | null;
  }>;
  docSections: Array<{
    id: string;
    filePath: string;
    heading: string;
    level: number;
    startLine: number;
    endLine: number;
    linkedPaths: string[];
    brokenLinks: string[];
    isOutdated: boolean;
  }>;
  branches: Array<{
    id: string;
    name: string;
    commitSha: string;
    isProtected: boolean;
    isDefault: boolean;
  }>;
  tags: Array<{
    id: string;
    name: string;
    commitSha: string;
  }>;
  issues: Array<{
    id: string;
    issueNumber: number;
    title: string;
    state: string;
    author: string | null;
    labels: string[];
    commentsCount: number;
    htmlUrl: string;
  }>;
}

export interface RepoSemanticSearchHit {
  id: string;
  repositoryId: string;
  repositoryName: string;
  chunkType: string;
  filePath: string;
  symbolName: string | null;
  startLine: number;
  endLine: number;
  commitSha: string | null;
  content: string;
  score: number;
  relatedTests: string[];
  relatedDocs: string[];
}

export interface GitHubWorkspaceResponse {
  repositories: GitHubRepoItem[];
  workflowRuns: GitHubRunItem[];
  pullRequests: GitHubPrItem[];
  projects: { id: string; code: string; name: string }[];
  oauthStatus: GitHubOAuthStatus;
  hasEnvToken: boolean;
}

export interface DiscoveredAzureProject {
  id: string;
  name: string;
  description: string | null;
  state: string;
  visibility: string;
  url: string;
}

export interface AzureBriefDoc {
  id: string;
  title: string;
  slug: string;
  content: string;
  projectId: string | null;
  updatedAt: Date | string;
}

export interface AzureConnectedAccount {
  id: string;
  username: string;
  scopes: string | null;
  organizations: string[];
  updatedAt: string;
}

export interface AzureOAuthStatus {
  oauthConfigured: boolean;
  connected: boolean;
  azureUsername: string | null;
  callbackUrl: string;
  accounts?: AzureConnectedAccount[];
  organizations?: string[];
}

export interface AzureDevOpsWorkspaceResponse {
  connections: AzureConnectionItem[];
  workItems: AzureWorkItemEntry[];
  projects: { id: string; code: string; name: string }[];
  briefs?: AzureBriefDoc[];
  hasEnvPat: boolean;
  defaultOrganization?: string;
  oauthStatus?: AzureOAuthStatus | null;
}

export interface AiWorkspaceProject {
  id: string;
  code: string;
  name: string;
  description: string | null;
  techStack: string | null;
  repositories: {
    id: string;
    fullName: string;
    defaultBranch: string;
    isPrivate: boolean;
  }[];
  azureConnection: {
    id: string;
    organization: string;
    azureProject: string;
    workItemCount: number;
  } | null;
  _count: { repositories: number; azureWorkItems: number; documents: number };
}

export interface AiWorkspaceRepoOption {
  id: string;
  fullName: string;
  defaultBranch: string;
  isPrivate: boolean;
  projectId: string | null;
  description: string | null;
}

export interface AiWorkspaceAzureOption {
  id: string;
  organization: string;
  azureProject: string;
  projectId: string;
  workItemCount: number;
}

export interface AiWorkspaceResponse {
  aiConfigured: boolean;
  provider: string;
  model: string;
  projects: AiWorkspaceProject[];
  repositories: AiWorkspaceRepoOption[];
  azureConnections: AiWorkspaceAzureOption[];
  stats: {
    projectsCount: number;
    reposCount: number;
    docsCount: number;
    workItemsCount: number;
  };
}

export type TicketLayer = 'FE' | 'BE' | 'QA' | 'General';

export interface GeneratedTicketItem {
  ref: string;
  parentRef: string;
  workItemType: string;
  layer?: TicketLayer;
  title: string;
  description: string;
  acceptanceCriteria: string;
  priority: number;
  effort: number | null;
  tags: string;
  areaPath: string;
  iterationPath: string;
  relevantFiles: string[];
}

export type RequirementTypeKey =
  | 'FUNCTIONAL'
  | 'NON_FUNCTIONAL'
  | 'TECHNICAL'
  | 'SECURITY'
  | 'INFRASTRUCTURE'
  | 'INTEGRATION'
  | 'UX_UI';

export type TicketTaskLayer = 'BE' | 'FE' | 'QA';

export interface TicketTaskBlueprint {
  layer: TicketTaskLayer;
  titlePattern: string;
  descriptionPattern: string;
  effort: number;
  tags: string[];
}

export interface TicketHierarchyBlueprint {
  titlePattern: string;
  descriptionPattern: string;
}

export interface TicketTemplateBlueprint {
  epic: TicketHierarchyBlueprint;
  feature: TicketHierarchyBlueprint;
  story: TicketHierarchyBlueprint;
  tasks: TicketTaskBlueprint[];
}

export interface TicketTemplateDefinition {
  requirementType: RequirementTypeKey;
  label: string;
  defaultBlueprint: TicketTemplateBlueprint;
  blueprint: TicketTemplateBlueprint;
  isCustomized: boolean;
  updatedAt: string | null;
}

export interface GenerateTicketsResponse {
  model: string;
  analysis: {
    summary: string;
    affectedModules: string[];
    risksAndDependencies: string[];
    duplicateWarnings: string[];
  };
  tickets: GeneratedTicketItem[];
  csvContent: string;
  fileName: string;
  contextSummary: {
    projectCode: string | null;
    repoName: string | null;
    repoNames?: string[];
    codeTreeCount: number;
    codeSnippetsCount: number;
    docsCount: number;
    azureProject: string | null;
    existingWorkItemsChecked: number;
    attachedFilesCount?: number;
    attachedFileNames?: string[];
  };
}

export interface RepoCommitItem {
  id: string;
  sha: string;
  message: string;
  author: string | null;
  authorEmail: string | null;
  branch: string | null;
  htmlUrl: string;
  committedAt: string | null;
}

export interface RepoPullRequestAnalyzed extends GitHubPrItem {
  description?: string | null;
  commitsJson?: Array<{ sha: string; message: string; author: string | null }> | null;
  analysisSummary?: string | null;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  affectedModules?: string[];
  relatedDocs?: string[];
  existingTests?: string[];
  recommendedTests?: string[];
  analyzedAt?: string | null;
}

export interface RepoTestProfileData {
  id: string;
  frameworks: string[];
  packageManager: string | null;
  scriptsJson: Record<string, string> | null;
  dependenciesJson: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  } | null;
  testFilesCount: number;
  testDirectories: string[];
  configFiles: string[];
  ciWorkflows: string[];
  requiredServices: string[];
  updatedAt: string;
}

export interface GitHubRepoWorkspaceData extends Omit<GitHubRepoIntelligence, 'summary'> {
  projectRepositories: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    language: string | null;
  }>;
  summary: GitHubRepoIntelligence['summary'] & {
    testFilesCount: number;
    commitsCount: number;
    openPrCount: number;
    workflowsCount: number;
  };
  commits: RepoCommitItem[];
  pullRequests: RepoPullRequestAnalyzed[];
  workflowRuns: GitHubRunItem[];
  workflows: GitHubWorkflowDef[];
  remoteBranches: string[];
  docFiles: { path: string; size: number }[];
  testProfile: RepoTestProfileData | null;
  testFiles: GitHubRepoIntelligence['files'];
  discoveredTests?: DiscoveredTestItem[];
  dependencies: {
    edges: Array<{
      id: string;
      sourcePath: string;
      sourceType: string;
      targetPath: string;
      targetType: string;
      rawImport: string;
      isTestLink: boolean;
    }>;
    topHubs: Array<{ path: string; dependentsCount: number }>;
    externalPackages: {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
  };
  hubDocuments: Array<{
    id: string;
    title: string;
    slug: string;
    filePath: string | null;
    branch: string | null;
    content: string;
    importedContent: string | null;
    syncStatus: 'LOCAL' | 'SYNCED' | 'MODIFIED' | 'PR_OPEN' | 'MERGED' | 'CONFLICT';
    prNumber: number | null;
    prUrl: string | null;
    prBranch: string | null;
    prUpdatedAt: string | null;
    version: number;
    updatedAt: string;
  }>;
  releases?: Array<{
    id: string;
    name: string;
    version: string;
    environment: string;
    status: string;
    releaseType: string;
    sourceBranch: string | null;
    targetTag: string | null;
    deploymentUrl: string | null;
    publishedAt: string | null;
    createdAt: string;
  }>;
}

export interface AskCodebaseResponse {
  answer: string;
  traceChain: string[];
  sources: RepoSemanticSearchHit[];
  usedAi: boolean;
}

export interface RepoDocEditResponse {
  filePath: string;
  branch: string;
  docSyncMode: 'READ_ONLY' | 'LOCAL_ONLY' | 'PR_BASED' | 'RESTRICTED';
  githubSha: string | null;
  githubContent: string;
  hubDocument: {
    id: string;
    title: string;
    content: string;
    syncStatus: string;
    prUrl: string | null;
    prNumber: number | null;
  } | null;
}

export interface ProposeDocPrResponse {
  mode: 'LOCAL_ONLY' | 'PR_BASED';
  documentId: string;
  syncStatus: string;
  prNumber: number | null;
  prUrl: string | null;
  prBranch: string | null;
}

export async function getProjectsData(): Promise<ProjectsWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<ProjectsWorkspaceResponse>('/projects', session.accessToken);
}

export async function getProjectDetailData(id: string): Promise<ProjectDetailResponse> {
  const session = await requireAuthSession();
  return apiGet<ProjectDetailResponse>(`/projects/${id}`, session.accessToken);
}

export async function getGitHubData(): Promise<GitHubWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<GitHubWorkspaceResponse>('/github', session.accessToken);
}

export async function getGitHubOAuthStatus(): Promise<{
  oauthStatus: GitHubOAuthStatus;
  hasEnvToken: boolean;
}> {
  const session = await requireAuthSession();
  return apiGet<{ oauthStatus: GitHubOAuthStatus; hasEnvToken: boolean }>(
    '/github/oauth/status',
    session.accessToken,
  );
}

export async function getRepositoryWorkspaceData(
  repoId: string,
): Promise<GitHubRepoWorkspaceData> {
  const session = await requireAuthSession();
  return apiGet<GitHubRepoWorkspaceData>(
    `/github/repos/${repoId}/workspace`,
    session.accessToken,
  );
}

export async function getAzureDevOpsData(): Promise<AzureDevOpsWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<AzureDevOpsWorkspaceResponse>('/azure-devops', session.accessToken);
}

export async function getAzureDevOpsOAuthStatus(): Promise<{
  oauthStatus: AzureOAuthStatus;
  hasEnvPat: boolean;
  defaultOrganization: string;
}> {
  const session = await requireAuthSession();
  return apiGet<{
    oauthStatus: AzureOAuthStatus;
    hasEnvPat: boolean;
    defaultOrganization: string;
  }>('/azure-devops/oauth/status', session.accessToken);
}

export async function getAiWorkspaceData(): Promise<AiWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<AiWorkspaceResponse>('/ai/workspace', session.accessToken);
}


