"use server";

import { revalidatePath } from "next/cache";
import { apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type {
  DecisionStatus,
  DocumentCategory,
  Priority,
  RequirementType,
  TaskStatus,
} from "@/lib/domain-types";

export async function quickCreateRequirementAction(input: {
  title: string;
  description: string;
  type: RequirementType;
  priority: Priority;
  moduleId?: string | null;
  acceptanceCriteria?: string | null;
}) {
  try {
    const session = await requirePermission("requirement:write");
    if (!input.moduleId) {
      return { ok: false as const, error: "Module ID is required" };
    }
    await apiPost(
      `/modules/${input.moduleId}/requirements`,
      {
        title: input.title,
        description: input.description,
        type: input.type,
        priority: input.priority,
        acceptanceCriteria: input.acceptanceCriteria,
      },
      session.accessToken
    );
    revalidatePath("/dashboard");
    revalidatePath("/modules");
    revalidatePath(`/modules/${input.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create requirement",
    };
  }
}

export async function quickCreateTaskAction(input: {
  title: string;
  description?: string | null;
  priority: Priority;
  status: TaskStatus;
  moduleId?: string | null;
  assigneeId?: string | null;
}) {
  try {
    const session = await requirePermission("task:write");
    if (!input.moduleId) {
      return { ok: false as const, error: "Module ID is required" };
    }
    await apiPost(
      `/modules/${input.moduleId}/tasks`,
      {
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: input.status,
        assigneeId: input.assigneeId,
      },
      session.accessToken
    );
    revalidatePath("/dashboard");
    revalidatePath("/modules");
    revalidatePath(`/modules/${input.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create task",
    };
  }
}

export async function quickCreateDecisionAction(input: {
  title: string;
  topic: string;
  description: string;
  proposedSolution?: string | null;
  status: DecisionStatus;
  moduleId?: string | null;
}) {
  try {
    const session = await requirePermission("decision:write");
    if (!input.moduleId) {
      return { ok: false as const, error: "Module ID is required" };
    }
    await apiPost(
      `/modules/${input.moduleId}/decisions`,
      {
        title: input.title,
        topic: input.topic,
        description: input.description,
        proposedSolution: input.proposedSolution,
        status: input.status,
      },
      session.accessToken
    );
    revalidatePath("/dashboard");
    revalidatePath("/modules");
    revalidatePath(`/modules/${input.moduleId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to record decision",
    };
  }
}

export async function quickCreateDocumentAction(input: {
  title: string;
  category: DocumentCategory;
  content: string;
  moduleId?: string | null;
}) {
  try {
    const session = await requirePermission("documentation:write");
    await apiPost("/documentation", input, session.accessToken);
    revalidatePath("/dashboard");
    revalidatePath("/documentation");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to create document",
    };
  }
}
