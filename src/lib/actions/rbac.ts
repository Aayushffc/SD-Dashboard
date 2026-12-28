"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost, apiPut } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";

export async function createRoleAction(input: {
  name: string;
  description?: string;
  permissionKeys: string[];
}) {
  try {
    const session = await requirePermission("settings:manage");
    await apiPost("/roles", input, session.accessToken);
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create role",
    };
  }
}

export async function updateRoleAction(
  roleId: string,
  input: {
    name: string;
    description?: string | null;
    isActive: boolean;
    permissionKeys: string[];
  },
) {
  try {
    const session = await requirePermission("settings:manage");
    await apiPatch(
      `/roles/${roleId}`,
      {
        name: input.name,
        description: input.description ?? null,
        isActive: input.isActive,
      },
      session.accessToken,
    );
    await apiPut(
      `/roles/${roleId}/permissions`,
      { permissionKeys: input.permissionKeys },
      session.accessToken,
    );
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update role",
    };
  }
}

export async function deleteRoleAction(roleId: string) {
  try {
    const session = await requirePermission("settings:manage");
    await apiDelete(`/roles/${roleId}`, session.accessToken);
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete role",
    };
  }
}
