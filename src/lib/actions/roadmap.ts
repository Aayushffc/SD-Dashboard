"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { logActivity } from "@/lib/services/activity";

const releaseStatusEnum = z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "ON_HOLD"]);
const milestoneStatusEnum = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "DELAYED"]);

const releaseSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5),
  status: releaseStatusEnum,
  targetDate: z.string().optional().nullable(),
  moduleIds: z.array(z.string()).optional().default([]),
});

const milestoneSchema = z.object({
  releaseId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().optional().nullable(),
  status: milestoneStatusEnum,
  targetDate: z.string().optional().nullable(),
});

export async function createReleaseAction(input: z.infer<typeof releaseSchema>) {
  try {
    const session = await requirePermission("roadmap:write");
    const parsed = releaseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid release data" };
    }

    const count = await prisma.release.count();
    const created = await prisma.release.create({
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description,
        status: parsed.data.status,
        targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
        sortOrder: count + 1,
      },
    });

    if (parsed.data.moduleIds.length > 0) {
      await prisma.platformModule.updateMany({
        where: { id: { in: parsed.data.moduleIds } },
        data: { releaseId: created.id },
      });
    }

    await logActivity({
      action: "ROADMAP_UPDATED",
      entityType: "Release",
      entityId: created.id,
      entityTitle: created.name,
      summary: `Created roadmap release ${created.code}: ${created.name}.`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create release",
    };
  }
}

export async function updateReleaseAction(
  releaseId: string,
  input: z.infer<typeof releaseSchema>
) {
  try {
    const session = await requirePermission("roadmap:write");
    const parsed = releaseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid release data" };
    }

    const updated = await prisma.release.update({
      where: { id: releaseId },
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description,
        status: parsed.data.status,
        targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
      },
    });

    // Update module associations cleanly
    await prisma.platformModule.updateMany({
      where: { releaseId, id: { notIn: parsed.data.moduleIds } },
      data: { releaseId: null },
    });
    if (parsed.data.moduleIds.length > 0) {
      await prisma.platformModule.updateMany({
        where: { id: { in: parsed.data.moduleIds } },
        data: { releaseId },
      });
    }

    await logActivity({
      action: "ROADMAP_UPDATED",
      entityType: "Release",
      entityId: updated.id,
      entityTitle: updated.name,
      summary: `Updated release ${updated.code} (${updated.status}).`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update release",
    };
  }
}

export async function deleteReleaseAction(releaseId: string) {
  try {
    const session = await requirePermission("roadmap:write");
    const existing = await prisma.release.findUnique({
      where: { id: releaseId },
      select: { id: true, code: true, name: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Release not found" };
    }

    await prisma.release.delete({ where: { id: releaseId } });

    await logActivity({
      action: "ROADMAP_UPDATED",
      entityType: "Release",
      entityId: existing.id,
      entityTitle: existing.name,
      summary: `Deleted release ${existing.code}.`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete release",
    };
  }
}

export async function createMilestoneAction(input: z.infer<typeof milestoneSchema>) {
  try {
    const session = await requirePermission("roadmap:write");
    const parsed = milestoneSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid milestone" };
    }

    const count = await prisma.milestone.count({
      where: { releaseId: parsed.data.releaseId },
    });

    const created = await prisma.milestone.create({
      data: {
        releaseId: parsed.data.releaseId,
        title: parsed.data.title,
        description: parsed.data.description || null,
        status: parsed.data.status,
        targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
        completedAt: parsed.data.status === "COMPLETED" ? new Date() : null,
        sortOrder: count + 1,
      },
    });

    await logActivity({
      action: created.status === "COMPLETED" ? "MILESTONE_COMPLETED" : "ROADMAP_UPDATED",
      entityType: "Milestone",
      entityId: created.id,
      entityTitle: created.title,
      summary: `Added milestone "${created.title}".`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create milestone",
    };
  }
}

export async function updateMilestoneAction(
  milestoneId: string,
  input: z.infer<typeof milestoneSchema>
) {
  try {
    const session = await requirePermission("roadmap:write");
    const parsed = milestoneSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid milestone" };
    }

    const updated = await prisma.milestone.update({
      where: { id: milestoneId },
      data: {
        releaseId: parsed.data.releaseId,
        title: parsed.data.title,
        description: parsed.data.description || null,
        status: parsed.data.status,
        targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
        completedAt: parsed.data.status === "COMPLETED" ? new Date() : null,
      },
    });

    await logActivity({
      action: updated.status === "COMPLETED" ? "MILESTONE_COMPLETED" : "ROADMAP_UPDATED",
      entityType: "Milestone",
      entityId: updated.id,
      entityTitle: updated.title,
      summary: `Updated milestone "${updated.title}" (${updated.status}).`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update milestone",
    };
  }
}

export async function updateMilestoneStatusAction(
  milestoneId: string,
  status: z.infer<typeof milestoneStatusEnum>
) {
  try {
    const session = await requirePermission("roadmap:write");
    const parsed = milestoneStatusEnum.safeParse(status);
    if (!parsed.success) {
      return { ok: false as const, error: "Invalid status" };
    }

    const updated = await prisma.milestone.update({
      where: { id: milestoneId },
      data: {
        status: parsed.data,
        completedAt: parsed.data === "COMPLETED" ? new Date() : null,
      },
    });

    await logActivity({
      action: parsed.data === "COMPLETED" ? "MILESTONE_COMPLETED" : "ROADMAP_UPDATED",
      entityType: "Milestone",
      entityId: updated.id,
      entityTitle: updated.title,
      summary: `Milestone "${updated.title}" marked ${parsed.data}.`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update milestone status",
    };
  }
}

export async function deleteMilestoneAction(milestoneId: string) {
  try {
    const session = await requirePermission("roadmap:write");
    const existing = await prisma.milestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, title: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Milestone not found" };
    }

    await prisma.milestone.delete({ where: { id: milestoneId } });

    await logActivity({
      action: "ROADMAP_UPDATED",
      entityType: "Milestone",
      entityId: existing.id,
      entityTitle: existing.title,
      summary: `Deleted milestone "${existing.title}".`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/roadmap");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete milestone",
    };
  }
}
