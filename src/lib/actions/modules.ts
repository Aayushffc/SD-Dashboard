"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/session";
import { logActivity } from "@/lib/services/activity";

const moduleStatusEnum = z.enum([
  "PROPOSED",
  "PLANNED",
  "IN_PROGRESS",
  "IN_REVIEW",
  "COMPLETED",
  "ON_HOLD",
]);

const priorityEnum = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

const moduleSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  shortDescription: z.string().trim().min(5).max(300),
  description: z.string().trim().min(5),
  purpose: z.string().trim().min(5),
  objectives: z.string().trim().optional().nullable(),
  status: moduleStatusEnum,
  priority: priorityEnum,
  progress: z.coerce.number().int().min(0).max(100),
  ownerId: z.string().optional().nullable(),
  releaseId: z.string().optional().nullable(),
});

const technicalSchema = z.object({
  architectureNotes: z.string().optional().nullable(),
  technicalConsiderations: z.string().optional().nullable(),
  dependenciesNote: z.string().optional().nullable(),
  integrationRequirements: z.string().optional().nullable(),
  implementationNotes: z.string().optional().nullable(),
});

const functionalityItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(500),
  expectedOutcome: z.string().trim().max(300).optional().default(""),
  status: z.string().trim().min(2).max(40),
});

const submoduleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(500),
  status: moduleStatusEnum,
  priority: priorityEnum,
  progress: z.coerce.number().int().min(0).max(100),
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function createModuleAction(input: z.infer<typeof moduleSchema>) {
  try {
    const session = await requirePermission("module:write");
    const parsed = moduleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid module data" };
    }

    const baseSlug = slugify(parsed.data.name) || slugify(parsed.data.code);
    const existingSlug = await prisma.platformModule.findUnique({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const count = await prisma.platformModule.count();

    const created = await prisma.platformModule.create({
      data: {
        code: parsed.data.code.toUpperCase(),
        slug,
        name: parsed.data.name,
        shortDescription: parsed.data.shortDescription,
        description: parsed.data.description,
        purpose: parsed.data.purpose,
        objectives: parsed.data.objectives || null,
        status: parsed.data.status,
        priority: parsed.data.priority,
        progress: parsed.data.progress,
        ownerId: parsed.data.ownerId || null,
        releaseId: parsed.data.releaseId || null,
        sortOrder: count + 1,
      },
    });

    await logActivity({
      action: "MODULE_CREATED",
      entityType: "PlatformModule",
      entityId: created.id,
      entityTitle: `${created.code}: ${created.name}`,
      summary: `Created platform module ${created.name}.`,
      moduleId: created.id,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    return { ok: true as const, moduleId: created.id };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create module",
    };
  }
}

export async function updateModuleAction(moduleId: string, input: z.infer<typeof moduleSchema>) {
  try {
    const session = await requirePermission("module:write");
    const parsed = moduleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid module data" };
    }

    const updated = await prisma.platformModule.update({
      where: { id: moduleId },
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        shortDescription: parsed.data.shortDescription,
        description: parsed.data.description,
        purpose: parsed.data.purpose,
        objectives: parsed.data.objectives || null,
        status: parsed.data.status,
        priority: parsed.data.priority,
        progress: parsed.data.progress,
        ownerId: parsed.data.ownerId || null,
        releaseId: parsed.data.releaseId || null,
      },
    });

    await logActivity({
      action: "MODULE_UPDATED",
      entityType: "PlatformModule",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.name}`,
      summary: `Updated module details (status: ${updated.status}, progress: ${updated.progress}%).`,
      moduleId: updated.id,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update module",
    };
  }
}

export async function updateModuleQuickFieldsAction(
  moduleId: string,
  fields: {
    status?: z.infer<typeof moduleStatusEnum>;
    priority?: z.infer<typeof priorityEnum>;
    progress?: number;
  }
) {
  try {
    const session = await requirePermission("module:write");
    const updated = await prisma.platformModule.update({
      where: { id: moduleId },
      data: {
        ...(fields.status ? { status: fields.status } : {}),
        ...(fields.priority ? { priority: fields.priority } : {}),
        ...(typeof fields.progress === "number" ? { progress: fields.progress } : {}),
      },
    });

    await logActivity({
      action: "MODULE_UPDATED",
      entityType: "PlatformModule",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.name}`,
      summary: `Updated module ${updated.name} (${updated.status}, ${updated.priority}).`,
      moduleId: updated.id,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update module",
    };
  }
}

export async function updateModuleTechnicalAction(
  moduleId: string,
  input: z.infer<typeof technicalSchema>
) {
  try {
    const session = await requirePermission("module:write");
    const parsed = technicalSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: "Invalid technical details" };
    }

    const updated = await prisma.platformModule.update({
      where: { id: moduleId },
      data: {
        architectureNotes: parsed.data.architectureNotes || null,
        technicalConsiderations: parsed.data.technicalConsiderations || null,
        dependenciesNote: parsed.data.dependenciesNote || null,
        integrationRequirements: parsed.data.integrationRequirements || null,
        implementationNotes: parsed.data.implementationNotes || null,
      },
    });

    await logActivity({
      action: "MODULE_UPDATED",
      entityType: "PlatformModule",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.name}`,
      summary: `Updated technical specifications for ${updated.name}.`,
      moduleId: updated.id,
      actorId: session.userId,
    });

    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update technical details",
    };
  }
}

export async function updateModuleFunctionalitiesAction(
  moduleId: string,
  items: z.infer<typeof functionalityItemSchema>[]
) {
  try {
    const session = await requirePermission("module:write");
    const parsed = z.array(functionalityItemSchema).safeParse(items);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid functionality entry" };
    }

    const updated = await prisma.platformModule.update({
      where: { id: moduleId },
      data: { functionalities: parsed.data },
    });

    await logActivity({
      action: "MODULE_UPDATED",
      entityType: "PlatformModule",
      entityId: updated.id,
      entityTitle: `${updated.code}: ${updated.name}`,
      summary: `Updated planned functionalities (${parsed.data.length} items) for ${updated.name}.`,
      moduleId: updated.id,
      actorId: session.userId,
    });

    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update functionalities",
    };
  }
}

export async function deleteModuleAction(moduleId: string) {
  try {
    const session = await requirePermission("module:delete");
    const existing = await prisma.platformModule.findUnique({
      where: { id: moduleId },
      select: { id: true, code: true, name: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Module not found" };
    }

    await prisma.platformModule.delete({ where: { id: moduleId } });

    await logActivity({
      action: "MODULE_UPDATED",
      entityType: "PlatformModule",
      entityId: existing.id,
      entityTitle: `${existing.code}: ${existing.name}`,
      summary: `Deleted module ${existing.name}.`,
      actorId: session.userId,
    });

    revalidatePath("/dashboard");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete module",
    };
  }
}

export async function createSubmoduleAction(
  moduleId: string,
  input: z.infer<typeof submoduleSchema>
) {
  try {
    const session = await requirePermission("module:write");
    const parsed = submoduleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid submodule data" };
    }

    const count = await prisma.submodule.count({ where: { moduleId } });
    const created = await prisma.submodule.create({
      data: {
        moduleId,
        name: parsed.data.name,
        description: parsed.data.description,
        status: parsed.data.status,
        priority: parsed.data.priority,
        progress: parsed.data.progress,
        sortOrder: count + 1,
      },
    });

    await logActivity({
      action: "SUBMODULE_CREATED",
      entityType: "Submodule",
      entityId: created.id,
      entityTitle: created.name,
      summary: `Added submodule "${created.name}".`,
      moduleId,
      actorId: session.userId,
    });

    revalidatePath("/modules");
    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to add submodule",
    };
  }
}

export async function updateSubmoduleAction(
  submoduleId: string,
  moduleId: string,
  input: z.infer<typeof submoduleSchema>
) {
  try {
    const session = await requirePermission("module:write");
    const parsed = submoduleSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid submodule data" };
    }

    const updated = await prisma.submodule.update({
      where: { id: submoduleId },
      data: parsed.data,
    });

    await logActivity({
      action: "SUBMODULE_UPDATED",
      entityType: "Submodule",
      entityId: updated.id,
      entityTitle: updated.name,
      summary: `Updated submodule "${updated.name}" (${updated.status}, ${updated.progress}%).`,
      moduleId,
      actorId: session.userId,
    });

    revalidatePath("/modules");
    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update submodule",
    };
  }
}

export async function deleteSubmoduleAction(submoduleId: string, moduleId: string) {
  try {
    const session = await requirePermission("module:write");
    const existing = await prisma.submodule.findUnique({
      where: { id: submoduleId },
      select: { id: true, name: true },
    });
    if (!existing) {
      return { ok: false as const, error: "Submodule not found" };
    }

    await prisma.submodule.delete({ where: { id: submoduleId } });

    await logActivity({
      action: "SUBMODULE_DELETED",
      entityType: "Submodule",
      entityId: existing.id,
      entityTitle: existing.name,
      summary: `Removed submodule "${existing.name}".`,
      moduleId,
      actorId: session.userId,
    });

    revalidatePath("/modules");
    revalidatePath(`/modules/${moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete submodule",
    };
  }
}
