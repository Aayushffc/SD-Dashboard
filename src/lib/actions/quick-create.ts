"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { logActivity } from "@/lib/services/activity";

const quickReqSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(5),
  type: z.enum([
    "FUNCTIONAL",
    "NON_FUNCTIONAL",
    "TECHNICAL",
    "SECURITY",
    "INFRASTRUCTURE",
    "INTEGRATION",
    "UX_UI",
  ]),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  moduleId: z.string().optional().nullable(),
  acceptanceCriteria: z.string().optional().nullable(),
});

const quickTaskSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().optional().nullable(),
  priority: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  status: z.enum(["BACKLOG", "PLANNED", "IN_PROGRESS", "IN_REVIEW", "COMPLETED"]),
  moduleId: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
});

const quickDecisionSchema = z.object({
  title: z.string().trim().min(3).max(150),
  topic: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5),
  proposedSolution: z.string().optional().nullable(),
  status: z.enum(["PROPOSED", "UNDER_DISCUSSION", "APPROVED", "REJECTED", "SUPERSEDED"]),
  moduleId: z.string().optional().nullable(),
});

const quickDocSchema = z.object({
  title: z.string().trim().min(3).max(150),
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
  content: z.string().trim().min(5),
  moduleId: z.string().optional().nullable(),
});

function makeCode(prefix: string): string {
  return `${prefix}-${Date.now().toString().slice(-5)}`;
}

export async function quickCreateRequirementAction(input: z.infer<typeof quickReqSchema>) {
  try {
    const session = await requirePermission("requirement:write");
    const parsed = quickReqSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid requirement" };
    }

    const code = makeCode("REQ");
    const created = await prisma.requirement.create({
      data: {
        code,
        title: parsed.data.title,
        description: parsed.data.description,
        type: parsed.data.type,
        priority: parsed.data.priority,
        status: "PROPOSED",
        moduleId: parsed.data.moduleId || null,
        acceptanceCriteria: parsed.data.acceptanceCriteria || null,
        ownerId: session.userId,
      },
    });

    await logActivity({
      action: "REQUIREMENT_CREATED",
      entityType: "Requirement",
      entityId: created.id,
      entityTitle: `${created.code}: ${created.title}`,
      summary: `Created requirement "${created.title}".`,
      moduleId: created.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    if (created.moduleId) revalidatePath(`/modules/${created.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create requirement",
    };
  }
}

export async function quickCreateTaskAction(input: z.infer<typeof quickTaskSchema>) {
  try {
    const session = await requirePermission("task:write");
    const parsed = quickTaskSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid task" };
    }

    const code = makeCode("TASK");
    const created = await prisma.task.create({
      data: {
        code,
        title: parsed.data.title,
        description: parsed.data.description || null,
        priority: parsed.data.priority,
        status: parsed.data.status,
        moduleId: parsed.data.moduleId || null,
        assigneeId: parsed.data.assigneeId || session.userId,
      },
    });

    await logActivity({
      action: created.status === "COMPLETED" ? "TASK_COMPLETED" : "TASK_CREATED",
      entityType: "Task",
      entityId: created.id,
      entityTitle: `${created.code}: ${created.title}`,
      summary: `Created task "${created.title}" (${created.status}).`,
      moduleId: created.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    if (created.moduleId) revalidatePath(`/modules/${created.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create task",
    };
  }
}

export async function quickCreateDecisionAction(input: z.infer<typeof quickDecisionSchema>) {
  try {
    const session = await requirePermission("decision:write");
    const parsed = quickDecisionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid decision" };
    }

    const code = makeCode("DEC");
    const created = await prisma.decision.create({
      data: {
        code,
        title: parsed.data.title,
        topic: parsed.data.topic,
        description: parsed.data.description,
        proposedSolution: parsed.data.proposedSolution || null,
        status: parsed.data.status,
        moduleId: parsed.data.moduleId || null,
        ownerId: session.userId,
      },
    });

    await logActivity({
      action: "DECISION_RECORDED",
      entityType: "Decision",
      entityId: created.id,
      entityTitle: `${created.code}: ${created.title}`,
      summary: `Recorded decision "${created.title}" (${created.status}).`,
      moduleId: created.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    if (created.moduleId) revalidatePath(`/modules/${created.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to record decision",
    };
  }
}

export async function quickCreateDocumentAction(input: z.infer<typeof quickDocSchema>) {
  try {
    const session = await requirePermission("documentation:write");
    const parsed = quickDocSchema.safeParse(input);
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

    await logActivity({
      action: "DOCUMENTATION_CREATED",
      entityType: "Document",
      entityId: created.id,
      entityTitle: created.title,
      summary: `Created documentation "${created.title}".`,
      moduleId: created.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create document",
    };
  }
}
