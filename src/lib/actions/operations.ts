"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";

const projectSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  status: z.enum(["ACTIVE", "PLANNING", "MAINTENANCE", "ARCHIVED"]),
  techStack: z.string().trim().max(240).optional().nullable(),
  ownerId: z.string().optional().nullable(),
});

const connectRepoSchema = z.object({
  repoInput: z.string().trim().min(3).max(250),
  projectId: z.string().optional().nullable(),
  token: z.string().trim().optional().nullable(),
  importReadmeToDocs: z.boolean().optional().default(true),
});

const azureConnectSchema = z.object({
  projectId: z.string().min(1),
  organization: z.string().trim().min(1).max(120),
  azureProject: z.string().trim().min(1).max(120),
  pat: z.string().trim().optional().nullable(),
});

function parseGitHubOwnerRepo(raw: string): { owner: string; repo: string } | null {
  const cleaned = raw.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  const urlMatch = cleaned.match(/github\.com\/([^/\s]+)\/([^/\s]+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const slashMatch = cleaned.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (slashMatch) {
    return { owner: slashMatch[1], repo: slashMatch[2] };
  }
  return null;
}

async function fetchGitHubSyncPayload(owner: string, repo: string, token?: string | null) {
  const authToken = token?.trim() || process.env.GITHUB_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Engineering-Operations-Hub",
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers,
    cache: "no-store",
  });
  if (!repoRes.ok) {
    if (repoRes.status === 404) {
      throw new Error(
        `Repository ${owner}/${repo} not found (or private without a GitHub token).`
      );
    }
    throw new Error(`GitHub API error (${repoRes.status}) while loading ${owner}/${repo}.`);
  }
  const repoJson = (await repoRes.json()) as {
    full_name: string;
    default_branch: string;
    html_url: string;
    description: string | null;
    private: boolean;
    stargazers_count: number;
  };

  // Fetch README (raw markdown)
  let readmeContent: string | null = null;
  const readmeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
    headers: { ...headers, Accept: "application/vnd.github.raw+json" },
    cache: "no-store",
  });
  if (readmeRes.ok) {
    readmeContent = await readmeRes.text();
  }

  // Fetch recent GitHub Actions runs
  const runsRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/runs?per_page=10`,
    { headers, cache: "no-store" }
  );
  const runsJson = runsRes.ok
    ? ((await runsRes.json()) as {
        workflow_runs?: {
          id: number;
          name?: string;
          head_branch?: string;
          head_sha?: string;
          event?: string;
          status?: string;
          conclusion?: string | null;
          html_url: string;
          run_number?: number;
          run_started_at?: string;
        }[];
      })
    : { workflow_runs: [] };

  // Fetch recent PRs
  const prsRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls?state=all&per_page=10`,
    { headers, cache: "no-store" }
  );
  const prsJson = prsRes.ok
    ? ((await prsRes.json()) as {
        number: number;
        title: string;
        state: string;
        html_url: string;
        user?: { login?: string };
        head?: { ref?: string };
        base?: { ref?: string };
      }[])
    : [];

  return {
    repoJson,
    readmeContent,
    runs: runsJson.workflow_runs ?? [],
    prs: Array.isArray(prsJson) ? prsJson : [],
  };
}

export async function createProjectAction(input: z.infer<typeof projectSchema>) {
  try {
    const session = await requirePermission("module:write");
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid project" };
    }

    await prisma.project.create({
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
        status: parsed.data.status,
        techStack: parsed.data.techStack || null,
        ownerId: parsed.data.ownerId || session.userId,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create project",
    };
  }
}

export async function updateProjectAction(
  projectId: string,
  input: z.infer<typeof projectSchema>
) {
  try {
    await requirePermission("module:write");
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid project" };
    }

    await prisma.project.update({
      where: { id: projectId },
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
        status: parsed.data.status,
        techStack: parsed.data.techStack || null,
        ownerId: parsed.data.ownerId || null,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update project",
    };
  }
}

export async function deleteProjectAction(projectId: string) {
  try {
    await requirePermission("module:write");
    await prisma.project.delete({ where: { id: projectId } });
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/azure-devops");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete project",
    };
  }
}

async function persistGitHubSync(
  owner: string,
  repo: string,
  projectId: string | null,
  token: string | null | undefined,
  importReadmeToDocs: boolean,
  userId: string
) {
  const { repoJson, readmeContent, runs, prs } = await fetchGitHubSyncPayload(
    owner,
    repo,
    token
  );
  const now = new Date();
  const openPrCount = prs.filter((p) => p.state === "open").length;

  const savedRepo = await prisma.repositoryConnection.upsert({
    where: { fullName: repoJson.full_name },
    update: {
      owner,
      repo,
      defaultBranch: repoJson.default_branch,
      url: repoJson.html_url,
      description: repoJson.description,
      isPrivate: repoJson.private,
      starsCount: repoJson.stargazers_count,
      openPrCount,
      ...(readmeContent !== null ? { readmeContent, readmeSyncedAt: now } : {}),
      lastSyncedAt: now,
      ...(projectId !== undefined ? { projectId } : {}),
    },
    create: {
      provider: "GITHUB",
      owner,
      repo,
      fullName: repoJson.full_name,
      defaultBranch: repoJson.default_branch,
      url: repoJson.html_url,
      description: repoJson.description,
      isPrivate: repoJson.private,
      starsCount: repoJson.stargazers_count,
      openPrCount,
      readmeContent,
      readmeSyncedAt: readmeContent ? now : null,
      lastSyncedAt: now,
      projectId,
    },
  });

  for (const run of runs) {
    await prisma.gitHubWorkflowRun.upsert({
      where: {
        repositoryId_githubRunId: {
          repositoryId: savedRepo.id,
          githubRunId: String(run.id),
        },
      },
      update: {
        name: run.name || "Workflow",
        branch: run.head_branch ?? null,
        commitSha: run.head_sha ? run.head_sha.slice(0, 7) : null,
        event: run.event ?? null,
        status: run.status ?? "unknown",
        conclusion: run.conclusion ?? null,
        htmlUrl: run.html_url,
        runNumber: run.run_number ?? null,
        startedAt: run.run_started_at ? new Date(run.run_started_at) : null,
      },
      create: {
        repositoryId: savedRepo.id,
        githubRunId: String(run.id),
        name: run.name || "Workflow",
        branch: run.head_branch ?? null,
        commitSha: run.head_sha ? run.head_sha.slice(0, 7) : null,
        event: run.event ?? null,
        status: run.status ?? "unknown",
        conclusion: run.conclusion ?? null,
        htmlUrl: run.html_url,
        runNumber: run.run_number ?? null,
        startedAt: run.run_started_at ? new Date(run.run_started_at) : null,
      },
    });
  }

  for (const pr of prs) {
    await prisma.gitHubPullRequest.upsert({
      where: {
        repositoryId_prNumber: {
          repositoryId: savedRepo.id,
          prNumber: pr.number,
        },
      },
      update: {
        title: pr.title,
        state: pr.state,
        author: pr.user?.login ?? null,
        sourceBranch: pr.head?.ref ?? null,
        targetBranch: pr.base?.ref ?? null,
        htmlUrl: pr.html_url,
      },
      create: {
        repositoryId: savedRepo.id,
        prNumber: pr.number,
        title: pr.title,
        state: pr.state,
        author: pr.user?.login ?? null,
        sourceBranch: pr.head?.ref ?? null,
        targetBranch: pr.base?.ref ?? null,
        htmlUrl: pr.html_url,
      },
    });
  }

  if (importReadmeToDocs && readmeContent) {
    const docSlug = `readme-${repoJson.full_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const existingDoc = await prisma.document.findUnique({ where: { slug: docSlug } });
    if (existingDoc) {
      await prisma.document.update({
        where: { id: existingDoc.id },
        data: {
          content: readmeContent,
          version: existingDoc.version + 1,
          projectId: savedRepo.projectId,
        },
      });
    } else {
      await prisma.document.create({
        data: {
          title: `${repoJson.full_name} — README`,
          slug: docSlug,
          category: "PRODUCT_OVERVIEW",
          content: readmeContent,
          projectId: savedRepo.projectId,
          authorId: userId,
        },
      });
    }
  }

  return { fullName: repoJson.full_name, runsCount: runs.length, prsCount: prs.length };
}

export async function connectAndSyncGitHubRepoAction(
  input: z.infer<typeof connectRepoSchema>
) {
  try {
    const session = await requirePermission("module:write");
    const parsed = connectRepoSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: "Enter a valid owner/repo or GitHub URL." };
    }

    const coords = parseGitHubOwnerRepo(parsed.data.repoInput);
    if (!coords) {
      return {
        ok: false as const,
        error: "Use format owner/repo or https://github.com/owner/repo.",
      };
    }

    const res = await persistGitHubSync(
      coords.owner,
      coords.repo,
      parsed.data.projectId || null,
      parsed.data.token,
      parsed.data.importReadmeToDocs,
      session.userId
    );

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/documentation");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to connect GitHub repository",
    };
  }
}

export async function syncGitHubRepoAction(
  repositoryId: string,
  optionalToken?: string | null
) {
  try {
    const session = await requirePermission("module:write");
    const existing = await prisma.repositoryConnection.findUnique({
      where: { id: repositoryId },
      select: { owner: true, repo: true, projectId: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Repository connection not found" };
    }

    const res = await persistGitHubSync(
      existing.owner,
      existing.repo,
      existing.projectId,
      optionalToken,
      true,
      session.userId
    );

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    revalidatePath("/documentation");
    return { ok: true as const, ...res };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync repository",
    };
  }
}

export async function deleteGitHubRepoAction(repositoryId: string) {
  try {
    await requirePermission("module:write");
    await prisma.repositoryConnection.delete({ where: { id: repositoryId } });
    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/github");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove repository",
    };
  }
}

export async function connectAndSyncAzureDevOpsAction(
  input: z.infer<typeof azureConnectSchema>
) {
  try {
    await requirePermission("module:write");
    const parsed = azureConnectSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid config" };
    }

    const { projectId, organization, azureProject, pat } = parsed.data;
    const activePat = pat?.trim() || process.env.AZURE_DEVOPS_PAT?.trim();

    await prisma.azureDevOpsConnection.upsert({
      where: { projectId },
      update: { organization, azureProject },
      create: { projectId, organization, azureProject },
    });

    if (!activePat) {
      revalidatePath("/azure-devops");
      revalidatePath("/projects");
      return {
        ok: true as const,
        syncedCount: 0,
        message: "Connection saved. Provide an Azure DevOps PAT (or set AZURE_DEVOPS_PAT) to pull work items.",
      };
    }

    const basicAuth = Buffer.from(`:${activePat}`).toString("base64");
    const wiqlUrl = `https://dev.azure.com/${encodeURIComponent(organization)}/${encodeURIComponent(
      azureProject
    )}/_apis/wit/wiql?api-version=7.1`;

    const wiqlRes = await fetch(wiqlUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query:
          "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project ORDER BY [System.ChangedDate] DESC",
      }),
      cache: "no-store",
    });

    if (!wiqlRes.ok) {
      throw new Error(`Azure DevOps API error (${wiqlRes.status}). Check org, project, and PAT.`);
    }

    const wiqlData = (await wiqlRes.json()) as {
      workItems?: { id: number }[];
    };
    const ids = (wiqlData.workItems ?? []).slice(0, 50).map((w) => w.id);

    if (ids.length > 0) {
      const batchUrl = `https://dev.azure.com/${encodeURIComponent(
        organization
      )}/${encodeURIComponent(azureProject)}/_apis/wit/workitems?ids=${ids.join(
        ","
      )}&fields=System.Id,System.Title,System.WorkItemType,System.State,System.AssignedTo,Microsoft.VSTS.Common.Priority&api-version=7.1`;

      const itemsRes = await fetch(batchUrl, {
        headers: { Authorization: `Basic ${basicAuth}` },
        cache: "no-store",
      });
      if (!itemsRes.ok) {
        throw new Error(`Azure DevOps batch fetch failed (${itemsRes.status}).`);
      }

      const itemsJson = (await itemsRes.json()) as {
        value?: {
          id: number;
          fields?: Record<string, unknown>;
          _links?: { html?: { href?: string } };
        }[];
      };

      for (const item of itemsJson.value ?? []) {
        const fields = item.fields ?? {};
        const assignedObj = fields["System.AssignedTo"] as { displayName?: string } | undefined;
        await prisma.azureWorkItem.upsert({
          where: { projectId_externalId: { projectId, externalId: item.id } },
          update: {
            title: String(fields["System.Title"] ?? `Work Item #${item.id}`),
            workItemType: String(fields["System.WorkItemType"] ?? "Task"),
            state: String(fields["System.State"] ?? "New"),
            assignedTo: assignedObj?.displayName ?? null,
            priority:
              typeof fields["Microsoft.VSTS.Common.Priority"] === "number"
                ? (fields["Microsoft.VSTS.Common.Priority"] as number)
                : null,
            url:
              item._links?.html?.href ??
              `https://dev.azure.com/${organization}/${azureProject}/_workitems/edit/${item.id}`,
          },
          create: {
            projectId,
            externalId: item.id,
            title: String(fields["System.Title"] ?? `Work Item #${item.id}`),
            workItemType: String(fields["System.WorkItemType"] ?? "Task"),
            state: String(fields["System.State"] ?? "New"),
            assignedTo: assignedObj?.displayName ?? null,
            priority:
              typeof fields["Microsoft.VSTS.Common.Priority"] === "number"
                ? (fields["Microsoft.VSTS.Common.Priority"] as number)
                : null,
            url:
              item._links?.html?.href ??
              `https://dev.azure.com/${organization}/${azureProject}/_workitems/edit/${item.id}`,
          },
        });
      }
    }

    await prisma.azureDevOpsConnection.update({
      where: { projectId },
      data: { lastSyncedAt: new Date(), workItemCount: ids.length },
    });

    revalidatePath("/dashboard");
    revalidatePath("/projects");
    revalidatePath("/azure-devops");
    return { ok: true as const, syncedCount: ids.length, message: null };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to sync Azure DevOps",
    };
  }
}

export async function deleteAzureConnectionAction(connectionId: string) {
  try {
    await requirePermission("module:write");
    await prisma.azureDevOpsConnection.delete({ where: { id: connectionId } });
    revalidatePath("/azure-devops");
    revalidatePath("/projects");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to remove connection",
    };
  }
}
