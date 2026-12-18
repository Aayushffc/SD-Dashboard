import { connection } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function getProjectsData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [projects, users, unassignedRepos] = await Promise.all([
    prisma.project.findMany({
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: {
        owner: { select: { id: true, name: true } },
        repositories: {
          orderBy: { fullName: "asc" },
          include: {
            _count: { select: { workflowRuns: true, pullRequests: true } },
          },
        },
        azureConnection: true,
        _count: { select: { azureWorkItems: true, documents: true } },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.repositoryConnection.findMany({
      where: { projectId: null },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true },
    }),
  ]);

  return { projects, users, unassignedRepos };
}

export async function getGitHubData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [repositories, workflowRuns, pullRequests, projects] = await Promise.all([
    prisma.repositoryConnection.findMany({
      orderBy: [{ lastSyncedAt: "desc" }, { fullName: "asc" }],
      include: {
        project: { select: { id: true, code: true, name: true } },
        _count: { select: { workflowRuns: true, pullRequests: true } },
      },
    }),
    prisma.gitHubWorkflowRun.findMany({
      take: 40,
      orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
      include: {
        repository: { select: { id: true, fullName: true } },
      },
    }),
    prisma.gitHubPullRequest.findMany({
      take: 40,
      orderBy: [{ updatedAt: "desc" }],
      include: {
        repository: { select: { id: true, fullName: true } },
      },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return {
    repositories,
    workflowRuns,
    pullRequests,
    projects,
    hasEnvToken: Boolean(process.env.GITHUB_TOKEN),
  };
}

export async function getAzureDevOpsData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [connections, workItems, projects] = await Promise.all([
    prisma.azureDevOpsConnection.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        project: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.azureWorkItem.findMany({
      take: 100,
      orderBy: [{ updatedAt: "desc" }],
      include: {
        project: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return {
    connections,
    workItems,
    projects,
    hasEnvPat: Boolean(process.env.AZURE_DEVOPS_PAT),
  };
}
