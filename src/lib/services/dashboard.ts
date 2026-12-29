import { apiGet } from '@/lib/api-client';
import { requireAuthSession } from '@/lib/session';
import type { ProjectStatus } from '@/lib/domain-types';

export interface DashboardDataResponse {
  stats: {
    projectsCount: number;
    repoCount: number;
    runsCount: number;
    workItemCount: number;
    docCount: number;
    projectReleasesCount?: number;
  };
  projects: {
    id: string;
    code: string;
    name: string;
    status: ProjectStatus;
    techStack: string | null;
    azureConnection: {
      organization: string;
      azureProject: string;
      workItemCount: number;
    } | null;
    _count: { repositories: number; azureWorkItems: number };
  }[];
  workflowRuns: {
    id: string;
    name: string;
    branch: string | null;
    status: string;
    conclusion: string | null;
    htmlUrl: string;
    startedAt: string | null;
    createdAt: string;
    repository: { id: string; fullName: string };
  }[];
  recentProjectReleases?: {
    id: string;
    name: string;
    version: string;
    environment: string;
    status: string;
    deploymentStatus: string;
    qaSignOffStatus: string;
    publishedAt: string | null;
    createdAt: string;
    project: { code: string; name: string };
  }[];
}

export interface ActivityLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityTitle: string;
  summary: string;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
}

export async function getDashboardData(): Promise<DashboardDataResponse> {
  const session = await requireAuthSession();
  return apiGet<DashboardDataResponse>('/dashboard', session.accessToken);
}

export async function getActivityLogsData(): Promise<{ activities: ActivityLogEntry[] }> {
  const session = await requireAuthSession();
  return apiGet<{ activities: ActivityLogEntry[] }>('/dashboard/activity', session.accessToken);
}
