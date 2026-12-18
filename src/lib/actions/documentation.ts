"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";

const docSchema = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.enum([
    "PRODUCT_OVERVIEW",
    "PLATFORM_ARCHITECTURE",
    "TECHNOLOGY_STACK",
    "DATABASE_DESIGN",
    "API_DOCUMENTATION",
    "MODULE_SPECIFICATIONS",
    "INTEGRATION_DOCUMENTATION",
    "SECURITY_ARCHITECTURE",
    "DEVELOPMENT_GUIDELINES",
    "DEPLOYMENT_DOCUMENTATION",
  ]),
  content: z.string().trim().min(1),
  projectId: z.string().optional().nullable(),
  moduleId: z.string().optional().nullable(),
});

export async function createDocumentAction(input: z.infer<typeof docSchema>) {
  try {
    const session = await requirePermission("documentation:write");
    const parsed = docSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid document" };
    }

    const slug = `${parsed.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)}-${Date.now().toString().slice(-4)}`;

    const created = await prisma.document.create({
      data: {
        title: parsed.data.title,
        slug,
        category: parsed.data.category,
        content: parsed.data.content,
        projectId: parsed.data.projectId || null,
        moduleId: parsed.data.moduleId || null,
        authorId: session.userId,
        revisions: {
          create: {
            version: 1,
            content: parsed.data.content,
            summary: "Initial version",
            editedById: session.userId,
          },
        },
      },
    });

    revalidatePath("/documentation");
    revalidatePath("/dashboard");
    return { ok: true as const, documentId: created.id };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create document",
    };
  }
}

export async function updateDocumentAction(
  documentId: string,
  input: z.infer<typeof docSchema>
) {
  try {
    const session = await requirePermission("documentation:write");
    const parsed = docSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid document" };
    }

    const existing = await prisma.document.findUnique({
      where: { id: documentId },
      select: { version: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Document not found" };
    }

    const nextVersion = existing.version + 1;

    await prisma.document.update({
      where: { id: documentId },
      data: {
        title: parsed.data.title,
        category: parsed.data.category,
        content: parsed.data.content,
        projectId: parsed.data.projectId || null,
        moduleId: parsed.data.moduleId || null,
        version: nextVersion,
        revisions: {
          create: {
            version: nextVersion,
            content: parsed.data.content,
            summary: `Revision v${nextVersion}`,
            editedById: session.userId,
          },
        },
      },
    });

    revalidatePath("/documentation");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update document",
    };
  }
}

export async function deleteDocumentAction(documentId: string) {
  try {
    await requirePermission("documentation:write");
    await prisma.document.delete({ where: { id: documentId } });
    revalidatePath("/documentation");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete document",
    };
  }
}

const settingsSchema = z.object({
  workspaceName: z.string().trim().min(2).max(120),
  currentPhase: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional().nullable(),
});

export async function updateWorkspaceSettingsAction(input: z.infer<typeof settingsSchema>) {
  try {
    await requirePermission("settings:manage");
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid settings" };
    }

    await prisma.workspaceSetting.upsert({
      where: { id: "default" },
      update: {
        workspaceName: parsed.data.workspaceName,
        currentPhase: parsed.data.currentPhase,
        description: parsed.data.description || null,
      },
      create: {
        id: "default",
        workspaceName: parsed.data.workspaceName,
        currentPhase: parsed.data.currentPhase,
        description: parsed.data.description || null,
      },
    });

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update settings",
    };
  }
}

export async function updateUserRoleAction(
  userId: string,
  role: "ADMIN" | "PROJECT_MANAGER" | "TEAM_MEMBER" | "VIEWER"
) {
  try {
    await requirePermission("team:manage");
    await prisma.user.update({
      where: { id: userId },
      data: { role },
    });
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update role",
    };
  }
}
