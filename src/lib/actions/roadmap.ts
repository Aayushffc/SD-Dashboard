"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type { MilestoneStatus, ReleaseStatus } from "@/lib/domain-types";

export async function createReleaseAction(input: {
  code: string;
  name: string;
  description: string;
  status: ReleaseStatus;
  targetDate?: string | null;
  moduleIds?: string[];
}) {
  try {
    const session = await requirePermission("roadmap:write");
    await apiPost("/roadmap/releases", input, session.accessToken);
    revalidatePath("/dashboard");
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
  input: {
    code: string;
    name: string;
    description: string;
    status: ReleaseStatus;
    targetDate?: string | null;
    moduleIds?: string[];
  }
) {
  try {
    const session = await requirePermission("roadmap:write");
    await apiPatch(`/roadmap/releases/${releaseId}`, input, session.accessToken);
    revalidatePath("/dashboard");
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
    await apiDelete(`/roadmap/releases/${releaseId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete release",
    };
  }
}

export async function createMilestoneAction(input: {
  releaseId: string;
  title: string;
  description?: string | null;
  status: MilestoneStatus;
  targetDate?: string | null;
}) {
  try {
    const session = await requirePermission("roadmap:write");
    await apiPost("/roadmap/milestones", input, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/modules");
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
  input: {
    releaseId: string;
    title: string;
    description?: string | null;
    status: MilestoneStatus;
    targetDate?: string | null;
  }
) {
  try {
    const session = await requirePermission("roadmap:write");
    await apiPatch(`/roadmap/milestones/${milestoneId}`, input, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/modules");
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
  status: MilestoneStatus
) {
  try {
    const session = await requirePermission("roadmap:write");
    await apiPatch(
      `/roadmap/milestones/${milestoneId}/status`,
      { status },
      session.accessToken
    );
    revalidatePath("/dashboard");
    revalidatePath("/modules");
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
    await apiDelete(`/roadmap/milestones/${milestoneId}`, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/modules");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete milestone",
    };
  }
}
