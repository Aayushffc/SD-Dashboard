import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { ProjectItem } from '@/components/projects/projects-workspace';
import type {
  GitHubPrItem,
  GitHubRepoItem,
  GitHubRunItem,
} from '@/components/github/github-workspace';
import type {
  AzureConnectionItem,
  AzureWorkItemEntry,
} from '@/components/azure-devops/azure-workspace';

export interface ProjectsWorkspaceResponse {
  projects: ProjectItem[];
  users: { id: string; name: string }[];
  unassignedRepos: { id: string; fullName: string }[];
}

export interface GitHubOAuthStatus {
  oauthConfigured: boolean;
  connected: boolean;
  githubUsername: string | null;
  patConfigured?: boolean;
  patUsername?: string | null;
  callbackUrl: string;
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

export interface AzureDevOpsWorkspaceResponse {
  connections: AzureConnectionItem[];
  workItems: AzureWorkItemEntry[];
  projects: { id: string; code: string; name: string }[];
  briefs?: AzureBriefDoc[];
  hasEnvPat: boolean;
  defaultOrganization?: string;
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

export interface GeneratedTicketItem {
  ref: string;
  parentRef: string;
  workItemType: string;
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
  };
}

export async function getProjectsData(): Promise<ProjectsWorkspaceResponse> {
  const session = await requireAuthSession();
  return apiGet<ProjectsWorkspaceResponse>('/projects', session.accessToken);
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
