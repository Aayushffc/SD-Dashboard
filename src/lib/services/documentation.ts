import { connection } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";

export async function getDocumentationData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [documents, projects, modules] = await Promise.all([
    prisma.document.findMany({
      orderBy: [{ updatedAt: "desc" }],
      include: {
        project: { select: { id: true, code: true, name: true } },
        module: { select: { id: true, code: true, name: true } },
        author: { select: { id: true, name: true } },
      },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.platformModule.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, name: true },
    }),
  ]);

  return { documents, projects, modules };
}

export async function getAiWorkspaceContextData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [projects, reposWithReadme, docsCount, workItemsCount] = await Promise.all([
    prisma.project.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { repositories: true, azureWorkItems: true, documents: true } },
      },
    }),
    prisma.repositoryConnection.count({ where: { readmeContent: { not: null } } }),
    prisma.document.count(),
    prisma.azureWorkItem.count(),
  ]);

  return {
    projects,
    reposWithReadme,
    docsCount,
    workItemsCount,
    aiConfigured: Boolean(process.env.OPENAI_API_KEY || process.env.AWS_BEDROCK_MODEL_ID),
  };
}

export async function getSettingsData() {
  await connection();
  if (!isDatabaseConfigured()) return null;

  const [workspace, users] = await Promise.all([
    prisma.workspaceSetting.findUnique({ where: { id: "default" } }),
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        designation: true,
        isActive: true,
      },
    }),
  ]);

  return {
    workspace: workspace ?? {
      id: "default",
      workspaceName: "Engineering Operations Hub",
      currentPhase: "Operational Hub",
      description: "",
      defaultTimezone: "UTC",
    },
    users,
    envStatus: {
      githubToken: Boolean(process.env.GITHUB_TOKEN),
      azurePat: Boolean(process.env.AZURE_DEVOPS_PAT),
      openAiKey: Boolean(process.env.OPENAI_API_KEY),
      bedrockConfigured: Boolean(process.env.AWS_BEDROCK_MODEL_ID),
    },
  };
}
