import { apiGet } from "@/lib/api-client";
import { requireAuthSession } from "@/lib/session";

export type DeliveryContentType =
  | "MOM"
  | "DAILY_UPDATE"
  | "WEEKLY_REPORT"
  | "RELEASE_NOTES"
  | "QA_REPORT"
  | "SECURITY_REPORT"
  | "ANNOUNCEMENT"
  | "REMINDER"
  | "DEPLOYMENT_NOTIFICATION"
  | "INCIDENT_NOTIFICATION"
  | "CUSTOM";

export type DeliveryChannelType = "EMAIL" | "MICROSOFT_TEAMS" | "DASHBOARD";

export type ScheduleFrequency =
  | "ONCE"
  | "DAILY"
  | "WEEKDAYS"
  | "WEEKLY"
  | "MONTHLY"
  | "CUSTOM";

export type ScheduleStatus =
  | "DRAFT"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED";

export type DeliveryStatus =
  | "QUEUED"
  | "PROCESSING"
  | "SENT"
  | "FAILED"
  | "PARTIALLY_FAILED"
  | "RETRY_SCHEDULED"
  | "CANCELLED"
  | "AWAITING_APPROVAL";

export type AutomationEventType =
  | "PR_MERGED"
  | "RELEASE_CREATED"
  | "DEPLOYMENT_SUCCEEDED"
  | "DEPLOYMENT_FAILED"
  | "TICKET_READY_FOR_QA"
  | "QA_COMPLETED"
  | "SECURITY_SCAN_COMPLETED"
  | "REQUIREMENT_APPROVED"
  | "TASK_OVERDUE"
  | "INCIDENT_CREATED";

export interface AutomationRuleRecord {
  id: string;
  name: string;
  description: string | null;
  eventType: AutomationEventType;
  isActive: boolean;
  conditions: {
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
  requireApproval: boolean;
  lastTriggeredAt: string | null;
  triggerCount: number;
  projectId: string | null;
  project: SchedulerProjectRef | null;
  template: { id: string; name: string; contentType: DeliveryContentType } | null;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      channelType: DeliveryChannelType;
      isActive: boolean;
    };
  }>;
}

export interface SchedulerProjectRef {
  id: string;
  code: string;
  name: string;
  repositories?: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    branches?: Array<{ name: string; isDefault: boolean }>;
  }>;
  azureConnection?: {
    id: string;
    organization: string;
    azureProject: string;
  } | null;
}

export interface ContentTemplateRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  contentType: DeliveryContentType;
  subjectTemplate: string;
  bodyTemplate: string;
  variables: string[];
  isSystem: boolean;
  projectId: string | null;
  project: SchedulerProjectRef | null;
  createdBy: { id: string; name: string } | null;
  updatedAt: string;
}

export interface DeliveryDestinationRecord {
  id: string;
  name: string;
  description: string | null;
  channelType: DeliveryChannelType;
  isDefault: boolean;
  isActive: boolean;
  emailRecipients: string[];
  ccRecipients: string[];
  bccRecipients: string[];
  teamsWebhookUrl: string | null;
  teamsTeamId: string | null;
  teamsTeamName: string | null;
  teamsChannelId: string | null;
  teamsChannelName: string | null;
  projectId: string | null;
  project: SchedulerProjectRef | null;
  updatedAt: string;
}

export interface DeliveryScheduleRecord {
  id: string;
  title: string;
  contentType: DeliveryContentType;
  subject: string;
  body: string;
  templateId: string | null;
  templateVariables: Record<string, string> | null;
  projectId: string | null;
  project: SchedulerProjectRef | null;
  template: { id: string; name: string; contentType: DeliveryContentType } | null;
  createdBy: { id: string; name: string; email: string } | null;
  frequency: ScheduleFrequency;
  status: ScheduleStatus;
  timezone: string;
  runAt: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  timeOfDay: string | null;
  weekdays: number[];
  dayOfMonth: number | null;
  intervalDays: number | null;
  endDate: string | null;
  maxOccurrences: number | null;
  occurrenceCount: number;
  skipNextRun: boolean;
  requireApproval: boolean;
  destinations: Array<{
    destination: {
      id: string;
      name: string;
      channelType: DeliveryChannelType;
      isActive: boolean;
    };
  }>;
  _count: { executions: number };
}

export interface DeliveryAttemptRecord {
  id: string;
  destinationName: string;
  channelType: DeliveryChannelType;
  status: DeliveryStatus;
  attemptNumber: number;
  providerResponse: string | null;
  errorMessage: string | null;
  nextRetryAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface DeliveryExecutionRecord {
  id: string;
  title: string;
  contentType: DeliveryContentType;
  subject: string;
  renderedBody: string;
  status: DeliveryStatus;
  triggerMode: string;
  scheduledFor: string | null;
  startedAt: string | null;
  completedAt: string | null;
  approvedAt: string | null;
  totalDestinations: number;
  sentCount: number;
  failedCount: number;
  errorSummary: string | null;
  createdAt: string;
  project: SchedulerProjectRef | null;
  schedule: { id: string; title: string; frequency: ScheduleFrequency } | null;
  triggeredBy: { id: string; name: string } | null;
  approvedBy: { id: string; name: string } | null;
  attempts: DeliveryAttemptRecord[];
}

export interface SchedulerWorkspaceData {
  stats: {
    totalSchedules: number;
    activeSchedules: number;
    pausedSchedules: number;
    totalTemplates: number;
    totalDestinations: number;
    sentDeliveries: number;
    failedDeliveries: number;
    awaitingApproval: number;
    totalRules: number;
    activeRules: number;
  };
  providerStatus: {
    smtpConfigured: boolean;
    smtpHost: string | null;
    smtpFrom: string;
    resendConfigured?: boolean;
    resendFrom?: string | null;
    smtpEnabled?: boolean;
    resendEnabled?: boolean;
    activeEmailProvider?: 'NONE' | 'SMTP' | 'RESEND';
    emailReady?: boolean;
    teamsWebhookConfigured: boolean;
  };
  schedules: DeliveryScheduleRecord[];
  templates: ContentTemplateRecord[];
  destinations: DeliveryDestinationRecord[];
  executions: DeliveryExecutionRecord[];
  projects: SchedulerProjectRef[];
  automationRules: AutomationRuleRecord[];
}

export async function getSchedulerWorkspaceData(): Promise<SchedulerWorkspaceData> {
  const session = await requireAuthSession();
  return apiGet<SchedulerWorkspaceData>("/scheduler", session.accessToken);
}
