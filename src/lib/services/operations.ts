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
  callbackUrl: string;
}

export interface GitHubWorkspaceResponse {
  repositories: GitHubRepoItem[];
  workflowRuns: GitHubRunItem[];
  pullRequests: GitHubPrItem[];
  projects: { id: string; code: string; name: string }[];
  oauthStatus: GitHubOAuthStatus;
  hasEnvToken: boolean;
}

export interface AzureDevOpsWorkspaceResponse {
  connections: AzureConnectionItem[];
  workItems: AzureWorkItemEntry[];
  projects: { id: string; code: string; name: string }[];
  hasEnvPat: boolean;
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
