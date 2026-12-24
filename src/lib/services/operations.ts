import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { ProjectStatus } from '@/lib/domain-types';
import type { DeliveryChannelType } from '@/lib/services/scheduler';
import type {
  ProjectReleaseEnvironment,
  ProjectReleaseStatus,
  ProjectReleaseType,
  ReleaseNoteAudience,
  ReleasePublicationStatus,
  ReleasePublishTarget,
} from '@/lib/services/releases';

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
  autoReleaseOnPush?: boolean;
  autoReleaseBranches?: string[];
  autoPublishToGitHub?: boolean;
  autoReleaseNotify?: boolean;
  githubWebhookId?: string | null;
  project: { id: string; code: string; name: string } | null;
  _count: { workflowRuns: number; pullRequests: number; releases?: number };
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
      category: string;
      version: number;
      updatedAt: string;
      author: { id: string; name: string } | null;
    }>;
  };
  users: { id: string; name: string }[];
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

export async function getAzureDevOpsData(): Promise<AzureDevOpsWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<AzureDevOpsWorkspaceResponse>('/azure-devops', session.accessToken);
}

export async function getAiWorkspaceData(): Promise<AiWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<AiWorkspaceResponse>('/ai/workspace', session.accessToken);
}
