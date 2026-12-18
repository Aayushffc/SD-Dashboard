"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { logActivity } from "@/lib/services/activity";

const taskStatusEnum = z.enum([
  "BACKLOG",
  "PLANNED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "COMPLETED",
]);

const priorityEnum = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
const hierarchyEnum = z.enum(["EPIC", "FEATURE", "STORY", "TASK", "SUBTASK"]);

const taskSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().optional().nullable(),
  implementationNotes: z.string().trim().optional().nullable(),
  dependenciesNote: z.string().trim().optional().nullable(),
  hierarchyType: hierarchyEnum,
  status: taskStatusEnum,
  priority: priorityEnum,
  dueDate: z.string().optional().nullable(),
  moduleId: z.string().optional().nullable(),
  submoduleId: z.string().optional().nullable(),
  requirementId: z.string().optional().nullable(),
  milestoneId: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
});

export async function createTaskAction(input: z.infer<typeof taskSchema>) {
  try {
    const session = await requirePermission("task:write");
    const parsed = taskSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid task data" };
    }

    const code = `TASK-${Date.now().toString().slice(-5)}`;
    const created = await prisma.task.create({
      data: {
        code,
        title: parsed.data.title,
        description: parsed.data.description || null,
        implementationNotes: parsed.data.implementationNotes || null,
        dependenciesNote: parsed.data.dependenciesNote || null,
        hierarchyType: parsed.data.hierarchyType,
        status: parsed.data.status,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
        moduleId: parsed.data.moduleId || null,
        submoduleId: parsed.data.submoduleId || null,
        requirementId: parsed.data.requirementId || null,
        milestoneId: parsed.data.milestoneId || null,
        assigneeId: parsed.data.assigneeId || null,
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
    revalidatePath("/tasks");
    revalidatePath("/roadmap");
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

export async function updateTaskAction(taskId: string, input: z.infer<typeof taskSchema>) {
  try {
    const session = await requirePermission("task:write");
    const parsed = taskSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid task data" };
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        title: parsed.data.title,
        description: parsed.data.description || null,
        implementationNotes: parsed.data.implementationNotes || null,
        dependenciesNote: parsed.data.dependenciesNote || null,
        hierarchyType: parsed.data.hierarchyType,
        status: parsed.data.status,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
        moduleId: parsed.data.moduleId || null,
        submoduleId: parsed.data.submoduleId || null,
        requirementId: parsed.data.requirementId || null,
        milestoneId: parsed.data.milestoneId || null,
        assigneeId: parsed.data.assigneeId || null,
      },
    });

    await logActivity({
      action: updated.status === "COMPLETED" ? "TASK_COMPLETED" : "TASK_UPDATED",
      entityType: "Task",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.title}`,
      summary: `Updated task "${updated.title}" (${updated.status}).`,
      moduleId: updated.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/tasks");
    revalidatePath("/roadmap");
    revalidatePath("/modules");
    if (updated.moduleId) revalidatePath(`/modules/${updated.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update task",
    };
  }
}

export async function updateTaskStatusAction(
  taskId: string,
  status: z.infer<typeof taskStatusEnum>
) {
  try {
    const session = await requirePermission("task:write");
    const parsed = taskStatusEnum.safeParse(status);
    if (!parsed.success) {
      return { ok: false as const, error: "Invalid task status" };
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: { status: parsed.data },
    });

    await logActivity({
      action: parsed.data === "COMPLETED" ? "TASK_COMPLETED" : "TASK_UPDATED",
      entityType: "Task",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.title}`,
      summary: `Moved task ${updated.code} to ${parsed.data}.`,
      moduleId: updated.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/tasks");
    revalidatePath("/roadmap");
    if (updated.moduleId) revalidatePath(`/modules/${updated.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update task status",
    };
  }
}

export async function deleteTaskAction(taskId: string) {
  try {
    const session = await requirePermission("task:write");
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, code: true, title: true, moduleId: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Task not found" };
    }

    await prisma.task.delete({ where: { id: taskId } });

    await logActivity({
      action: "TASK_DELETED",
      entityType: "Task",
      entityId: existing.id,
      entityTitle: `${existing.code}: ${existing.title}`,
      summary: `Deleted task ${existing.code}.`,
      moduleId: existing.moduleId,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/tasks");
    revalidatePath("/roadmap");
    revalidatePath("/modules");
    if (existing.moduleId) revalidatePath(`/modules/${existing.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete task",
    };
  }
}
