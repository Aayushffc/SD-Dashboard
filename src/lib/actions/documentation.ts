"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost } from "@/lib/api-client";
import { requirePermission } from "@/lib/session";
import type { DocumentCategory, UserRole } from "@/lib/domain-types";

export async function createDocumentAction(input: {
  title: string;
  category: DocumentCategory;
  content: string;
  projectId?: string | null;
  moduleId?: string | null;
}) {
  try {
    const session = await requirePermission("documentation:write");
    const created = await apiPost<{ id: string }>(
      "/documentation",
      input,
      session.accessToken
    );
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
  input: {
    title: string;
    category: DocumentCategory;
    content: string;
    projectId?: string | null;
    moduleId?: string | null;
  }
) {
  try {
    const session = await requirePermission("documentation:write");
    await apiPatch(`/documentation/${documentId}`, input, session.accessToken);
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
    const session = await requirePermission("documentation:write");
    await apiDelete(`/documentation/${documentId}`, session.accessToken);
    revalidatePath("/documentation");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete document",
    };
  }
}

export async function updateWorkspaceSettingsAction(input: {
  workspaceName: string;
  currentPhase: string;
  description?: string | null;
  defaultTimezone?: string;
}) {
  try {
    const session = await requirePermission("settings:manage");
    await apiPatch("/settings", input, session.accessToken);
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

export async function updateEmailProviderSettingsAction(input: {
  activeEmailProvider?: "NONE" | "SMTP" | "RESEND";
  smtpEnabled?: boolean;
  resendEnabled?: boolean;
}) {
  try {
    const session = await requirePermission("settings:manage");
    const updated = await apiPatch<{
      workspace: {
        activeEmailProvider: "NONE" | "SMTP" | "RESEND";
        smtpEnabled: boolean;
        resendEnabled: boolean;
      };
    }>("/settings/email-provider", input, session.accessToken);
    revalidatePath("/settings");
    revalidatePath("/scheduler");
    return { ok: true as const, workspace: updated.workspace };
  } catch (err) {
    return {
      ok: false as const,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update email provider settings",
    };
  }
}

export async function updateUserRoleAction(userId: string, role: UserRole) {
  try {
    const session = await requirePermission("team:manage");
    await apiPatch(`/users/${userId}`, { role }, session.accessToken);
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update role",
    };
  }
}
