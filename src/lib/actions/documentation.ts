"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { requireAuthSession, requirePermission } from "@/lib/session";
import type { DocumentCategory } from "@/lib/domain-types";
import type { DocumentRevisionsResponse } from "@/lib/services/operations";

export async function createDocumentAction(input: {
  title: string;
  category: DocumentCategory;
  content: string;
  projectId: string;
}) {
  try {
    const session = await requirePermission("documentation:write");
    const created = await apiPost<{ id: string }>(
      "/documentation",
      input,
      session.accessToken
    );
    revalidatePath(`/projects/${input.projectId}`);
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
    projectId: string;
  }
) {
  try {
    const session = await requirePermission("documentation:write");
    await apiPatch(`/documentation/${documentId}`, input, session.accessToken);
    revalidatePath(`/projects/${input.projectId}`);
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update document",
    };
  }
}

export async function deleteDocumentAction(
  documentId: string,
  projectId?: string | null,
) {
  try {
    const session = await requirePermission("documentation:write");
    await apiDelete(`/documentation/${documentId}`, session.accessToken);
    if (projectId) {
      revalidatePath("/projects", "layout");
    }
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to delete document",
    };
  }
}

export async function fetchDocumentRevisionsAction(documentId: string) {
  try {
    const session = await requireAuthSession();
    const data = await apiGet<DocumentRevisionsResponse>(
      `/documentation/${documentId}/revisions`,
      session.accessToken,
    );
    return { ok: true as const, data };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to load version history",
    };
  }
}

export async function restoreDocumentRevisionAction(
  documentId: string,
  revisionId: string,
  projectId?: string | null,
) {
  try {
    const session = await requirePermission("documentation:write");
    const doc = await apiPost<{ id: string; version: number; content: string }>(
      `/documentation/${documentId}/revisions/${revisionId}/restore`,
      {},
      session.accessToken,
    );
    if (projectId) {
      revalidatePath("/projects", "layout");
    }
    return { ok: true as const, doc };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to restore version",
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

export async function updateUserRoleAction(userId: string, roleIds: string[]) {
  try {
    const session = await requirePermission("team:manage");
    await apiPatch(`/users/${userId}`, { roleIds }, session.accessToken);
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Failed to update role",
    };
  }
}
