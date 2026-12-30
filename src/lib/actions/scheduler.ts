"use server";

import { revalidatePath } from "next/cache";
import { apiDelete, apiPatch, apiPost } from "@/lib/api-client";
import { requireAuthSession } from "@/lib/session";
import type {
  AutomationEventType,
  DeliveryChannelType,
  DeliveryContentType,
  ScheduleFrequency,
  ScheduleStatus,
} from "@/lib/services/scheduler";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

function toMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Unexpected error";
}

export async function createTemplateAction(input: {
  name: string;
  description?: string | null;
  contentType: DeliveryContentType;
  subjectTemplate: string;
  bodyTemplate: string;
  variables: string[];
  projectId?: string | null;
}): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/scheduler/templates", input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateTemplateAction(
  id: string,
  input: {
    name?: string;
    description?: string | null;
    contentType?: DeliveryContentType;
    subjectTemplate?: string;
    bodyTemplate?: string;
    variables?: string[];
    projectId?: string | null;
  },
): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(`/scheduler/templates/${id}`, input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteTemplateAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/scheduler/templates/${id}`, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function createDestinationAction(input: {
  name: string;
  description?: string | null;
  channelType: DeliveryChannelType;
  isDefault?: boolean;
  isActive?: boolean;
  emailRecipients?: string[];
  ccRecipients?: string[];
  bccRecipients?: string[];
  teamsWebhookUrl?: string | null;
  teamsTeamName?: string | null;
  teamsChannelName?: string | null;
  projectId?: string | null;
}): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/scheduler/destinations", input, session.accessToken);
    revalidatePath("/scheduler");
    if (input.projectId) {
      revalidatePath(`/projects/${input.projectId}`);
    }
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function toggleDestinationActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(`/scheduler/destinations/${id}`, { isActive }, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteDestinationAction(
  id: string,
  projectId?: string | null,
): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/scheduler/destinations/${id}`, session.accessToken);
    revalidatePath("/scheduler");
    if (projectId) {
      revalidatePath(`/projects/${projectId}`);
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function createScheduleAction(input: {
  title: string;
  contentType: DeliveryContentType;
  subject: string;
  body: string;
  templateId?: string | null;
  templateVariables?: Record<string, string> | null;
  projectId?: string | null;
  destinationIds: string[];
  frequency: ScheduleFrequency;
  status?: ScheduleStatus;
  timezone: string;
  runAt: string;
  timeOfDay?: string | null;
  weekdays?: number[];
  dayOfMonth?: number | null;
  intervalDays?: number | null;
  endDate?: string | null;
  maxOccurrences?: number | null;
  requireApproval?: boolean;
  sendNow?: boolean;
}): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/scheduler/schedules", input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function pauseScheduleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/schedules/${id}/pause`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function resumeScheduleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/schedules/${id}/resume`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function skipNextScheduleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/schedules/${id}/skip-next`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function duplicateScheduleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/schedules/${id}/duplicate`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function runScheduleNowAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/schedules/${id}/run-now`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteScheduleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/scheduler/schedules/${id}`, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function triggerAdHocDeliveryAction(input: {
  title: string;
  contentType: DeliveryContentType;
  subject: string;
  body: string;
  templateId?: string | null;
  templateVariables?: Record<string, string> | null;
  projectId?: string | null;
  destinationIds: string[];
  requireApproval?: boolean;
}): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/scheduler/deliveries/trigger", input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function approveDeliveryAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/deliveries/${id}/approve`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function retryDeliveryAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/deliveries/${id}/retry`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function cancelDeliveryAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost(`/scheduler/deliveries/${id}/cancel`, {}, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function createAutomationRuleAction(input: {
  name: string;
  description?: string | null;
  eventType: AutomationEventType;
  isActive?: boolean;
  conditions?: {
    repositoryId?: string;
    azureConnectionId?: string;
    branch?: string;
    environment?: string;
    severity?: string;
    onlyOnFailure?: boolean;
  } | null;
  contentType: DeliveryContentType;
  subjectTemplate: string;
  bodyTemplate: string;
  templateId?: string | null;
  projectId?: string | null;
  destinationIds: string[];
  requireApproval?: boolean;
}): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost("/scheduler/rules", input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function updateAutomationRuleAction(
  id: string,
  input: {
    name?: string;
    description?: string | null;
    eventType?: AutomationEventType;
    isActive?: boolean;
    conditions?: {
      repositoryId?: string;
      azureConnectionId?: string;
      branch?: string;
      environment?: string;
      severity?: string;
      onlyOnFailure?: boolean;
    } | null;
    contentType?: DeliveryContentType;
    subjectTemplate?: string;
    bodyTemplate?: string;
    projectId?: string | null;
    destinationIds?: string[];
    requireApproval?: boolean;
  },
): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(`/scheduler/rules/${id}`, input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function toggleAutomationRuleAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    const data = await apiPatch(`/scheduler/rules/${id}`, { isActive }, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function deleteAutomationRuleAction(id: string): Promise<ActionResult> {
  try {
    const session = await requireAuthSession();
    await apiDelete(`/scheduler/rules/${id}`, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}

export async function triggerAutomationEventAction(input: {
  eventType: AutomationEventType;
  projectId?: string | null;
  context: Record<string, string>;
}): Promise<ActionResult<{ matchedRules: number }>> {
  try {
    const session = await requireAuthSession();
    const data = await apiPost<{ matchedRules: number }>("/scheduler/events/trigger", input, session.accessToken);
    revalidatePath("/scheduler");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: toMessage(err) };
  }
}
