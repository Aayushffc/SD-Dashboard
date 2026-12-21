"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type { ModuleStatus, Priority } from "@/lib/domain-types";

export async function createModuleAction(input: {
  code: string;
  name: string;
  shortDescription: string;
  description: string;
  purpose: string;
  objectives?: string | null;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
  ownerId?: string | null;
  releaseId?: string | null;
}) {
  try {
    const session = await requirePermission("module:write");
    const created = await apiPost<{ id: string }>("/modules", input, session.accessToken);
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

export async function updateModuleAction(
  moduleId: string,
  input: {
    code: string;
    name: string;
    shortDescription: string;
    description: string;
    purpose: string;
    objectives?: string | null;
    status: ModuleStatus;
    priority: Priority;
    progress: number;
    ownerId?: string | null;
    releaseId?: string | null;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(`/modules/${moduleId}`, input, session.accessToken);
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
    status?: ModuleStatus;
    priority?: Priority;
    progress?: number;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(`/modules/${moduleId}/quick-fields`, fields, session.accessToken);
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
  input: {
    architectureNotes?: string | null;
    technicalConsiderations?: string | null;
    dependenciesNote?: string | null;
    integrationRequirements?: string | null;
    implementationNotes?: string | null;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(`/modules/${moduleId}/technical`, input, session.accessToken);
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
  items: {
    name: string;
    description: string;
    expectedOutcome?: string;
    status: string;
  }[]
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(
      `/modules/${moduleId}/functionalities`,
      { items },
      session.accessToken
    );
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
    await apiDelete(`/modules/${moduleId}`, session.accessToken);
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
  input: {
    name: string;
    description: string;
    status: ModuleStatus;
    priority: Priority;
    progress: number;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPost(`/modules/${moduleId}/submodules`, input, session.accessToken);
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
  input: {
    name: string;
    description: string;
    status: ModuleStatus;
    priority: Priority;
    progress: number;
  }
) {
  try {
    const session = await requirePermission("module:write");
    await apiPatch(
      `/modules/${moduleId}/submodules/${submoduleId}`,
      input,
      session.accessToken
    );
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
    await apiDelete(
      `/modules/${moduleId}/submodules/${submoduleId}`,
      session.accessToken
    );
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
