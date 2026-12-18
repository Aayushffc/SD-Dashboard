"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { logActivity } from "@/lib/services/activity";

const workflowStatusEnum = z.enum(["DRAFT", "ACTIVE", "UNDER_REVIEW", "ARCHIVED"]);

const stepSchema = z.object({
  title: z.string().trim().min(2).max(120),
  owner: z.string().trim().max(80).optional().default(""),
  note: z.string().trim().max(240).optional().default(""),
});

const workflowSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(3).max(400),
  responsibleParties: z.string().trim().max(160).optional().nullable(),
  status: workflowStatusEnum,
  documentation: z.string().trim().optional().nullable(),
  moduleId: z.string().optional().nullable(),
  ownerId: z.string().optional().nullable(),
  steps: z.array(stepSchema).min(1),
});

export async function createWorkflowAction(input: z.infer<typeof workflowSchema>) {
  try {
    const session = await requirePermission("documentation:write");
    const parsed = workflowSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid workflow" };
    }

    const created = await prisma.workflowProcess.create({
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        responsibleParties: parsed.data.responsibleParties || null,
        status: parsed.data.status,
        documentation: parsed.data.documentation || null,
        moduleId: parsed.data.moduleId || null,
        ownerId: parsed.data.ownerId || session.userId,
        steps: parsed.data.steps,
      },
    });

    await logActivity({
      action: "WORKFLOW_CREATED",
      entityType: "WorkflowProcess",
      entityId: created.id,
      entityTitle: created.title,
      summary: `Created workflow "${created.title}" (${parsed.data.steps.length} steps).`,
      moduleId: created.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/workflows");
    revalidatePath("/dashboard");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create workflow",
    };
  }
}

export async function updateWorkflowAction(
  workflowId: string,
  input: z.infer<typeof workflowSchema>
) {
  try {
    const session = await requirePermission("documentation:write");
    const parsed = workflowSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid workflow" };
    }

    const updated = await prisma.workflowProcess.update({
      where: { id: workflowId },
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        responsibleParties: parsed.data.responsibleParties || null,
        status: parsed.data.status,
        documentation: parsed.data.documentation || null,
        moduleId: parsed.data.moduleId || null,
        ownerId: parsed.data.ownerId || null,
        steps: parsed.data.steps,
      },
    });

    await logActivity({
      action: "WORKFLOW_CREATED",
      entityType: "WorkflowProcess",
      entityId: updated.id,
      entityTitle: updated.title,
      summary: `Updated workflow "${updated.title}" (${updated.status}).`,
      moduleId: updated.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/workflows");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update workflow",
    };
  }
}

export async function updateWorkflowStatusAction(
  workflowId: string,
  status: z.infer<typeof workflowStatusEnum>
) {
  try {
    await requirePermission("documentation:write");
    await prisma.workflowProcess.update({
      where: { id: workflowId },
      data: { status },
    });
    revalidatePath("/workflows");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update status",
    };
  }
}

export async function deleteWorkflowAction(workflowId: string) {
  try {
    await requirePermission("documentation:write");
    await prisma.workflowProcess.delete({ where: { id: workflowId } });
    revalidatePath("/workflows");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete workflow",
    };
  }
}
