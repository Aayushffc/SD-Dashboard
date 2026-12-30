"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  FolderKanban,
  GitBranch,
  Info,
  Mail,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SkipForward,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { useToast } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import { PageHeader } from "@/components/shared/page-header";
import {
  approveDeliveryAction,
  cancelDeliveryAction,
  createAutomationRuleAction,
  createDestinationAction,
  createScheduleAction,
  createTemplateAction,
  deleteAutomationRuleAction,
  deleteDestinationAction,
  deleteScheduleAction,
  deleteTemplateAction,
  duplicateScheduleAction,
  pauseScheduleAction,
  resumeScheduleAction,
  retryDeliveryAction,
  runScheduleNowAction,
  skipNextScheduleAction,
  toggleAutomationRuleAction,
  toggleDestinationActiveAction,
  triggerAdHocDeliveryAction,
  triggerAutomationEventAction,
  updateAutomationRuleAction,
  updateTemplateAction,
} from "@/lib/actions/scheduler";
import type {
  AutomationEventType,
  AutomationRuleRecord,
  ContentTemplateRecord,
  DeliveryChannelType,
  DeliveryContentType,
  DeliveryDestinationRecord,
  DeliveryExecutionRecord,
  DeliveryStatus,
  ScheduleFrequency,
  ScheduleStatus,
  SchedulerProjectRef,
  SchedulerWorkspaceData,
} from "@/lib/services/scheduler";

const CONTENT_TYPE_LABELS: Record<DeliveryContentType, string> = {
  MOM: "Meeting Minutes (MOM)",
  DAILY_UPDATE: "Daily Update",
  WEEKLY_REPORT: "Weekly Engineering Report",
  RELEASE_NOTES: "Release Notes",
  QA_REPORT: "QA Report",
  SECURITY_REPORT: "Security Report",
  ANNOUNCEMENT: "Project Announcement",
  REMINDER: "Reminder",
  DEPLOYMENT_NOTIFICATION: "Deployment Notification",
  INCIDENT_NOTIFICATION: "Incident Notification",
  CUSTOM: "Custom Message",
};

const FREQUENCY_LABELS: Record<ScheduleFrequency, string> = {
  ONCE: "One-time",
  DAILY: "Every Day",
  WEEKDAYS: "Weekdays (Mon–Fri)",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  CUSTOM: "Custom Interval",
};

const EVENT_TYPE_LABELS: Record<AutomationEventType, string> = {
  PR_MERGED: "PR Merged",
  RELEASE_CREATED: "Release Created",
  DEPLOYMENT_SUCCEEDED: "Deployment Succeeded",
  DEPLOYMENT_FAILED: "Deployment Failed",
  TICKET_READY_FOR_QA: "Ticket Moved to Ready for QA",
  QA_COMPLETED: "QA Execution Completed",
  SECURITY_SCAN_COMPLETED: "Security Scan Completed",
  REQUIREMENT_APPROVED: "Requirement Approved",
  TASK_OVERDUE: "Task Overdue",
  INCIDENT_CREATED: "Incident Created",
};

const WEEKDAY_OPTIONS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

const COMPOSER_STEPS = [
  { id: 1, label: "Content" },
  { id: 2, label: "Send to" },
  { id: 3, label: "When" },
] as const;

const RULE_STEPS = [
  { id: 1, label: "Trigger" },
  { id: 2, label: "Message" },
  { id: 3, label: "Send to" },
] as const;

const CONNECTED_RULE_EVENTS: AutomationEventType[] = [
  "PR_MERGED",
  "RELEASE_CREATED",
  "DEPLOYMENT_SUCCEEDED",
  "DEPLOYMENT_FAILED",
  "QA_COMPLETED",
  "TICKET_READY_FOR_QA",
];

const GITHUB_AUTOMATION_EVENTS = new Set<AutomationEventType>([
  "PR_MERGED",
  "RELEASE_CREATED",
  "DEPLOYMENT_SUCCEEDED",
  "DEPLOYMENT_FAILED",
  "QA_COMPLETED",
  "SECURITY_SCAN_COMPLETED",
]);

const DEPLOYMENT_AUTOMATION_EVENTS = new Set<AutomationEventType>([
  "DEPLOYMENT_SUCCEEDED",
  "DEPLOYMENT_FAILED",
]);

const FAILURE_FILTER_EVENTS = new Set<AutomationEventType>([
  "QA_COMPLETED",
  "SECURITY_SCAN_COMPLETED",
]);

const AZURE_AUTOMATION_EVENTS = new Set<AutomationEventType>([
  "TICKET_READY_FOR_QA",
  "REQUIREMENT_APPROVED",
  "TASK_OVERDUE",
]);

const ENVIRONMENT_OPTIONS = ["production", "staging", "development"] as const;

function getProjectBranchOptions(
  project: SchedulerProjectRef | null | undefined,
  repoId: string,
): Array<{ name: string; isDefault: boolean }> {
  const repos = project?.repositories ?? [];
  if (repos.length === 0) return [];
  const targetRepos =
    repoId !== "ALL" ? repos.filter((r) => r.id === repoId) : repos;
  const seen = new Map<string, boolean>();
  for (const repo of targetRepos) {
    const branches =
      repo.branches && repo.branches.length > 0
        ? repo.branches
        : [{ name: repo.defaultBranch, isDefault: true }];
    for (const b of branches) {
      if (!seen.has(b.name) || b.isDefault) {
        seen.set(b.name, Boolean(b.isDefault || seen.get(b.name)));
      }
    }
  }
  return Array.from(seen.entries())
    .map(([name, isDefault]) => ({ name, isDefault }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));
}

function getDefaultStatusForEvent(event: AutomationEventType): string {
  if (event === "DEPLOYMENT_FAILED") return "failed";
  if (FAILURE_FILTER_EVENTS.has(event)) return "failed";
  return "succeeded";
}

function getRuleDefaultsForEvent(event: AutomationEventType): {
  contentType: DeliveryContentType;
  subject: string;
  body: string;
} {
  switch (event) {
    case "PR_MERGED":
      return {
        contentType: "RELEASE_NOTES",
        subject: "[{{ProjectName}}] PR Merged to {{branch}} ({{Repository}})",
        body: "PR **{{prTitle}}** was merged into `{{branch}}` on **{{Repository}}**.\n\nSummary:\n{{summary}}",
      };
    case "RELEASE_CREATED":
      return {
        contentType: "RELEASE_NOTES",
        subject: "[{{ProjectName}}] Release {{Version}} Published ({{Repository}})",
        body: "Release **{{Version}}** is now out for **{{Repository}}** (`{{branch}}`).\n\n{{summary}}",
      };
    case "DEPLOYMENT_FAILED":
      return {
        contentType: "DEPLOYMENT_NOTIFICATION",
        subject: "[{{ProjectName}}] Deployment Failed on {{branch}} ({{Repository}})",
        body: "Deployment workflow failed on **{{Repository}}** (`{{branch}}`).\n\nDetails:\n{{summary}}",
      };
    case "DEPLOYMENT_SUCCEEDED":
      return {
        contentType: "DEPLOYMENT_NOTIFICATION",
        subject: "[{{ProjectName}}] Deployment Succeeded on {{branch}} ({{Repository}})",
        body: "Deployment succeeded for **{{Repository}}** (`{{branch}}`).\n\n{{summary}}",
      };
    case "QA_COMPLETED":
      return {
        contentType: "QA_REPORT",
        subject: "[{{ProjectName}}] QA Run {{status}} on {{branch}} ({{Repository}})",
        body: "Automated QA completed on **{{Repository}}** (`{{branch}}`).\n\nSummary:\n{{summary}}",
      };
    case "TICKET_READY_FOR_QA":
      return {
        contentType: "QA_REPORT",
        subject: "[{{ProjectName}}] Items Ready for QA ({{AzureBoard}})",
        body: "Azure Boards update for **{{AzureBoard}}**:\n\n{{summary}}",
      };
    default:
      return {
        contentType: "ANNOUNCEMENT",
        subject: "[{{ProjectName}}] Engineering Event Notification",
        body: "Event triggered for **{{ProjectName}}**.\n\n{{summary}}",
      };
  }
}

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Compose",
    text: "Pick a content type (or a template) and edit the message.",
  },
  {
    step: "2",
    title: "Choose destinations",
    text: "Select Email, Teams, or Dashboard channels - add new ones.",
  },
  {
    step: "3",
    title: "Send or schedule",
    text: "Send immediately, or set when and how often it repeats.",
  },
];

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Singapore",
];

type TabKey = "overview" | "schedules" | "rules" | "deliveries" | "templates" | "destinations";

const TABS: Array<{ id: TabKey; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "schedules", label: "Schedules" },
  { id: "rules", label: "Automation Rules" },
  { id: "deliveries", label: "Delivery History" },
  { id: "templates", label: "Templates" },
  { id: "destinations", label: "Destinations" },
];

function formatDateTime(iso: string | null | undefined, tz?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      ...(tz ? { timeZone: tz } : {}),
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

function extractVariables(subject: string, body: string): string[] {
  const matches = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  for (const str of [subject, body]) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(str)) !== null) {
      matches.add(m[1]);
    }
  }
  return Array.from(matches);
}

function ChannelIcon({ channel }: { channel: DeliveryChannelType }) {
  if (channel === "EMAIL") return <Mail className="h-3.5 w-3.5 shrink-0 text-status-info" />;
  if (channel === "MICROSOFT_TEAMS")
    return <MessageSquare className="h-3.5 w-3.5 shrink-0 text-brand-text" />;
  return <FileText className="h-3.5 w-3.5 shrink-0 text-status-success" />;
}

function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const styles: Record<ScheduleStatus, string> = {
    ACTIVE: "bg-status-success/10 text-status-success border-status-success/30",
    PAUSED: "bg-status-warning/10 text-status-warning border-status-warning/30",
    DRAFT: "bg-muted text-muted-foreground border-border",
    COMPLETED: "bg-status-info/10 text-status-info border-status-info/30",
    CANCELLED: "bg-status-error/10 text-status-error border-status-error/30",
  };
  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {status}
    </Badge>
  );
}

function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const styles: Record<DeliveryStatus, string> = {
    SENT: "bg-status-success/10 text-status-success border-status-success/30",
    FAILED: "bg-status-error/10 text-status-error border-status-error/30",
    PARTIALLY_FAILED: "bg-status-warning/10 text-status-warning border-status-warning/30",
    RETRY_SCHEDULED: "bg-status-warning/10 text-status-warning border-status-warning/30",
    AWAITING_APPROVAL: "bg-brand-subtle text-brand-text border-brand/30",
    PROCESSING: "bg-status-info/10 text-status-info border-status-info/30",
    QUEUED: "bg-muted text-muted-foreground border-border",
    CANCELLED: "bg-muted text-muted-foreground border-border",
  };
  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}

function DestinationPickerGrid({
  selectedProjectId,
  selectedProjectName,
  activeDestinations,
  selectedIds,
  onToggle,
  onSelectAll,
  onClearAll,
  onAddDestination,
  canEdit,
}: {
  selectedProjectId: string | null;
  selectedProjectName?: string;
  activeDestinations: DeliveryDestinationRecord[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearAll: () => void;
  onAddDestination: () => void;
  canEdit: boolean;
}) {
  const projectChannels = selectedProjectId
    ? activeDestinations.filter((d) => d.projectId === selectedProjectId)
    : [];
  const companyWideChannels = selectedProjectId
    ? activeDestinations.filter((d) => !d.projectId)
    : activeDestinations;
  const visibleDestinations = [...projectChannels, ...companyWideChannels];
  const allSelected =
    visibleDestinations.length > 0 &&
    visibleDestinations.every((d) => selectedIds.includes(d.id));

  function renderCard(dest: DeliveryDestinationRecord) {
    const selected = selectedIds.includes(dest.id);
    const channelLabel =
      dest.channelType === "EMAIL"
        ? "Email"
        : dest.channelType === "MICROSOFT_TEAMS"
          ? "Microsoft Teams"
          : "Dashboard Log";
    const scopeLabel = dest.project
      ? dest.project.code
      : "Company-wide";
    const channelTint =
      dest.channelType === "EMAIL"
        ? "bg-status-info/10"
        : dest.channelType === "MICROSOFT_TEAMS"
          ? "bg-brand/10"
          : "bg-status-success/10";

    return (
      <button
        key={dest.id}
        type="button"
        onClick={() => onToggle(dest.id)}
        aria-pressed={selected}
        className={`group flex min-h-[62px] cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
          selected
            ? "border-brand bg-brand/5 shadow-sm ring-1 ring-brand/20"
            : "border-border bg-card hover:border-foreground/20 hover:bg-muted/30 hover:shadow-sm"
        }`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${channelTint}`}
        >
          <ChannelIcon channel={dest.channelType} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-foreground">
            {dest.name}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
            {channelLabel} · {scopeLabel}
          </span>
        </span>
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
            selected
              ? "border-brand bg-brand text-brand-foreground"
              : "border-border bg-background text-transparent group-hover:border-foreground/30"
          }`}
        >
          <Check className="h-3 w-3" />
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label className="text-[13px] font-medium text-foreground">Destinations</Label>
          {selectedIds.length > 0 && (
            <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-medium text-brand-text">
              {selectedIds.length} selected
            </span>
          )}
        </div>
        {visibleDestinations.length > 0 && (
          <button
            type="button"
            onClick={() =>
              allSelected
                ? onClearAll()
                : onSelectAll(visibleDestinations.map((d) => d.id))
            }
            className="cursor-pointer text-xs font-medium text-brand-text hover:underline"
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
        )}
      </div>

      {selectedProjectId ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {selectedProjectName ? `${selectedProjectName} channels` : "Project channels"}
              </span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {projectChannels.map(renderCard)}
              {canEdit && (
                <button
                  type="button"
                  onClick={onAddDestination}
                  className="flex min-h-[62px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border bg-background px-3.5 py-3 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand-text"
                >
                  <Plus className="h-4 w-4" />
                  Add project channel
                </button>
              )}
            </div>
          </div>

          {companyWideChannels.length > 0 && (
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Company-wide &amp; Internal Log
              </span>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {companyWideChannels.map(renderCard)}
              </div>
            </div>
          )}
        </div>
      ) : visibleDestinations.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Plus className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[13px] font-medium text-foreground">No destinations yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Add an email list, Teams channel, or dashboard log.
            </p>
          </div>
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              className="mt-1 h-9 rounded-xl px-4"
              onClick={onAddDestination}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add destination
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {visibleDestinations.map(renderCard)}
          {canEdit && (
            <button
              type="button"
              onClick={onAddDestination}
              className="flex min-h-[62px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border bg-background px-3.5 py-3 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand-text"
            >
              <Plus className="h-4 w-4" />
              Add destination
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SchedulerWorkspace({
  initialData,
  canEdit,
  canApprove,
}: {
  initialData: SchedulerWorkspaceData;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [deliveryFilter, setDeliveryFilter] = useState<string>("ALL");
  const [deliverySearch, setDeliverySearch] = useState("");
  const [deliveryTypeFilter, setDeliveryTypeFilter] = useState<string>("ALL");
  const notify = useToast();

  // Unified delivery composer (send now or schedule)
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerStep, setComposerStep] = useState<1 | 2 | 3>(1);
  const [isAdHocMode, setIsAdHocMode] = useState(false);
  const [contentType, setContentType] = useState<DeliveryContentType>("WEEKLY_REPORT");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string>("NONE");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [templateVars, setTemplateVars] = useState<Record<string, string>>({});
  const [selectedDestinationIds, setSelectedDestinationIds] = useState<string[]>(() =>
    initialData.destinations.filter((d) => d.isDefault && d.isActive).map((d) => d.id),
  );
  const [frequency, setFrequency] = useState<ScheduleFrequency>("WEEKLY");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [runAtLocal, setRunAtLocal] = useState(() => {
    const dt = new Date(Date.now() + 60 * 60_000);
    dt.setMinutes(0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [weekdays, setWeekdays] = useState<number[]>([5]);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [intervalDays, setIntervalDays] = useState(3);
  const [requireApproval, setRequireApproval] = useState(false);

  // Template modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplType, setTplType] = useState<DeliveryContentType>("CUSTOM");
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  // Automation Rule 3-step Wizard (mirrors New Delivery + project hierarchy)
  const defaultRuleProjectId = initialData.projects[0]?.id ?? "";
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleStep, setRuleStep] = useState<1 | 2 | 3>(1);
  const [ruleName, setRuleName] = useState("");
  const [ruleProjectId, setRuleProjectId] = useState(defaultRuleProjectId);
  const [ruleEvent, setRuleEvent] = useState<AutomationEventType>("PR_MERGED");
  const [ruleRepoId, setRuleRepoId] = useState("ALL");
  const [ruleBranchCond, setRuleBranchCond] = useState("");
  const [ruleEnvCond, setRuleEnvCond] = useState("");
  const [ruleOnlyFailure, setRuleOnlyFailure] = useState(false);
  const [ruleContentType, setRuleContentType] = useState<DeliveryContentType>("RELEASE_NOTES");
  const [ruleSubject, setRuleSubject] = useState("[{{ProjectName}}] PR Merged to {{branch}} ({{Repository}})");
  const [ruleBody, setRuleBody] = useState(
    "PR **{{prTitle}}** was merged into `{{branch}}` on **{{Repository}}**.\n\nSummary:\n{{summary}}",
  );
  const [ruleRequireApproval, setRuleRequireApproval] = useState(false);
  const [ruleDestinationIds, setRuleDestinationIds] = useState<string[]>(() =>
    defaultRuleProjectId
      ? initialData.destinations
          .filter(
            (d) =>
              d.isActive &&
              (d.projectId === defaultRuleProjectId ||
                (!d.projectId && (d.isDefault || d.channelType === "DASHBOARD"))),
          )
          .map((d) => d.id)
      : [],
  );

  // Event simulator modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [simEventType, setSimEventType] = useState<AutomationEventType>("PR_MERGED");
  const [simProjectId, setSimProjectId] = useState(defaultRuleProjectId);
  const [simRepoId, setSimRepoId] = useState(
    initialData.projects[0]?.repositories?.[0]?.id ?? "ALL",
  );
  const [simBranch, setSimBranch] = useState(
    initialData.projects[0]?.repositories?.[0]?.defaultBranch ?? "main",
  );
  const [simEnvironment, setSimEnvironment] = useState("production");
  const [simStatus, setSimStatus] = useState("succeeded");
  const [simSummary, setSimSummary] = useState("Automated event notification test.");

  // Destination modal
  const [destModalOpen, setDestModalOpen] = useState(false);
  const [destName, setDestName] = useState("");
  const [destChannel, setDestChannel] = useState<DeliveryChannelType>("MICROSOFT_TEAMS");
  const [destEmails, setDestEmails] = useState("");
  const [destCc, setDestCc] = useState("");
  const [destWebhook, setDestWebhook] = useState("");
  const [destTeamName, setDestTeamName] = useState("");
  const [destChannelName, setDestChannelName] = useState("");
  const [destProjectId, setDestProjectId] = useState("NONE");

  // Execution detail modal
  const [selectedExecution, setSelectedExecution] = useState<DeliveryExecutionRecord | null>(null);

  const activeDestinations = useMemo(
    () => initialData.destinations.filter((d) => d.isActive),
    [initialData.destinations],
  );

  const selectedRuleProject = useMemo(
    () => initialData.projects.find((p) => p.id === ruleProjectId) ?? null,
    [initialData.projects, ruleProjectId],
  );

  const selectedRuleRepos = useMemo(
    () => selectedRuleProject?.repositories ?? [],
    [selectedRuleProject],
  );

  const ruleBranchOptions = useMemo(
    () => getProjectBranchOptions(selectedRuleProject, ruleRepoId),
    [selectedRuleProject, ruleRepoId],
  );

  const simProject = useMemo(
    () => initialData.projects.find((p) => p.id === simProjectId) ?? null,
    [initialData.projects, simProjectId],
  );

  const simProjectRepos = useMemo(
    () => simProject?.repositories ?? [],
    [simProject],
  );

  const simBranchOptions = useMemo(
    () => getProjectBranchOptions(simProject, simRepoId),
    [simProject, simRepoId],
  );

  const simRuleMatchPreview = useMemo(() => {
    const resolvedStatus = FAILURE_FILTER_EVENTS.has(simEventType)
      ? simStatus
      : getDefaultStatusForEvent(simEventType);
    const sameEventAndProject = initialData.automationRules.filter(
      (r) => r.eventType === simEventType && (!r.project?.id || r.project.id === simProjectId),
    );
    const matched: AutomationRuleRecord[] = [];
    const skipped: Array<{ name: string; reason: string }> = [];

    for (const rule of sameEventAndProject) {
      if (!rule.isActive) {
        skipped.push({ name: rule.name, reason: "Rule is paused" });
        continue;
      }
      const cond = rule.conditions ?? {};
      if (
        GITHUB_AUTOMATION_EVENTS.has(simEventType) &&
        typeof cond.repositoryId === "string" &&
        cond.repositoryId.trim() &&
        simRepoId !== cond.repositoryId.trim()
      ) {
        const repoName =
          simProjectRepos.find((rp) => rp.id === cond.repositoryId)?.fullName ?? "another repo";
        skipped.push({ name: rule.name, reason: `Scoped to ${repoName}` });
        continue;
      }
      if (
        AZURE_AUTOMATION_EVENTS.has(simEventType) &&
        typeof cond.azureConnectionId === "string" &&
        cond.azureConnectionId.trim() &&
        simProject?.azureConnection?.id !== cond.azureConnectionId.trim()
      ) {
        skipped.push({ name: rule.name, reason: "Azure Board not connected on this project" });
        continue;
      }
      if (
        GITHUB_AUTOMATION_EVENTS.has(simEventType) &&
        typeof cond.branch === "string" &&
        cond.branch.trim() &&
        simBranch !== "ALL" &&
        simBranch.toLowerCase() !== cond.branch.trim().toLowerCase()
      ) {
        skipped.push({ name: rule.name, reason: `Expects branch "${cond.branch}"` });
        continue;
      }
      if (
        GITHUB_AUTOMATION_EVENTS.has(simEventType) &&
        typeof cond.branch === "string" &&
        cond.branch.trim() &&
        simBranch === "ALL"
      ) {
        skipped.push({ name: rule.name, reason: `Expects branch "${cond.branch}"` });
        continue;
      }
      if (
        DEPLOYMENT_AUTOMATION_EVENTS.has(simEventType) &&
        typeof cond.environment === "string" &&
        cond.environment.trim() &&
        simEnvironment !== "ALL" &&
        simEnvironment.toLowerCase() !== cond.environment.trim().toLowerCase()
      ) {
        skipped.push({ name: rule.name, reason: `Expects "${cond.environment}" environment` });
        continue;
      }
      if (
        FAILURE_FILTER_EVENTS.has(simEventType) &&
        cond.onlyOnFailure === true &&
        ["passed", "succeeded", "success"].includes(resolvedStatus.toLowerCase())
      ) {
        skipped.push({ name: rule.name, reason: "Only triggers on failure" });
        continue;
      }
      if (rule.destinations.filter((d) => d.destination.isActive).length === 0) {
        skipped.push({ name: rule.name, reason: "No active destination channels" });
        continue;
      }
      matched.push(rule);
    }

    return { matched, skipped, resolvedStatus };
  }, [
    initialData.automationRules,
    simEventType,
    simProjectId,
    simProject,
    simProjectRepos,
    simRepoId,
    simBranch,
    simEnvironment,
    simStatus,
  ]);

  const selectedComposerProjectName = useMemo(
    () => initialData.projects.find((p) => p.id === projectId)?.name,
    [initialData.projects, projectId],
  );

  const destinationsByProjectGroup = useMemo(() => {
    const groups = new Map<string, { label: string; items: typeof initialData.destinations }>();
    for (const dest of initialData.destinations) {
      const key = dest.project?.id ?? "GLOBAL";
      const label = dest.project ? `${dest.project.name} (${dest.project.code})` : "Company-wide";
      const group = groups.get(key) ?? { label, items: [] };
      group.items.push(dest);
      groups.set(key, group);
    }
    return Array.from(groups.entries()).map(([key, val]) => ({ key, ...val }));
  }, [initialData]);

  const filteredExecutions = useMemo(() => {
    const q = deliverySearch.trim().toLowerCase();
    return initialData.executions.filter((e) => {
      if (deliveryFilter === "FAILED") {
        if (
          e.status !== "FAILED" &&
          e.status !== "PARTIALLY_FAILED" &&
          e.status !== "RETRY_SCHEDULED"
        ) {
          return false;
        }
      } else if (deliveryFilter !== "ALL" && e.status !== deliveryFilter) {
        return false;
      }

      if (deliveryTypeFilter !== "ALL" && e.contentType !== deliveryTypeFilter) {
        return false;
      }

      if (q) {
        const hay = [
          e.title,
          e.subject,
          e.renderedBody,
          e.project?.name ?? "",
          e.project?.code ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [initialData.executions, deliveryFilter, deliverySearch, deliveryTypeFilter]);

  function applyContentTypeTemplate(type: DeliveryContentType, forceReplace = true) {
    setContentType(type);
    const match = initialData.templates.find((t) => t.contentType === type);
    if (match && forceReplace) {
      setTemplateId(match.id);
      setSubject(match.subjectTemplate);
      setBody(match.bodyTemplate);
      const vars: Record<string, string> = {};
      for (const v of match.variables) vars[v] = "";
      setTemplateVars(vars);
    } else if (!match && forceReplace) {
      setTemplateId(null);
    }
  }

  function handleComposerProjectChange(nextProjectId: string) {
    setProjectId(nextProjectId);
    if (nextProjectId !== "NONE") {
      setSelectedDestinationIds(
        activeDestinations
          .filter(
            (d) =>
              d.projectId === nextProjectId ||
              (!d.projectId && (d.isDefault || d.channelType === "DASHBOARD")),
          )
          .map((d) => d.id),
      );
      const proj = initialData.projects.find((p) => p.id === nextProjectId);
      if (proj) {
        setTemplateVars((prev) => ({ ...prev, ProjectName: proj.name }));
      }
    } else {
      setSelectedDestinationIds(
        activeDestinations.filter((d) => d.isDefault).map((d) => d.id),
      );
    }
  }

  function openDestinationModal(defaultProjectId = "NONE") {
    setDestProjectId(defaultProjectId);
    setDestModalOpen(true);
  }

  function openComposer(adHoc: boolean, prefillTemplate?: ContentTemplateRecord) {
    setComposerStep(1);
    setIsAdHocMode(adHoc);
    setRequireApproval(false);
    if (prefillTemplate) {
      setTemplateId(prefillTemplate.id);
      setContentType(prefillTemplate.contentType);
      setSubject(prefillTemplate.subjectTemplate);
      setBody(prefillTemplate.bodyTemplate);
      const initialVars: Record<string, string> = {};
      for (const v of prefillTemplate.variables) {
        initialVars[v] = "";
      }
      setTemplateVars(initialVars);
    } else {
      applyContentTypeTemplate("WEEKLY_REPORT", true);
    }
    setComposerOpen(true);
  }

  function toggleDestination(id: string) {
    setSelectedDestinationIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleWeekday(day: number) {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function handleSubmitComposer() {
    if (!subject.trim() || !body.trim()) {
      notify.error("Subject and message body are required.");
      return;
    }
    if (selectedDestinationIds.length === 0) {
      notify.error("Select at least one delivery destination.");
      return;
    }

    const deliveryTitle = subject.trim().split("\n")[0] || CONTENT_TYPE_LABELS[contentType];

    startTransition(async () => {
      if (isAdHocMode) {
        const res = await triggerAdHocDeliveryAction({
          title: deliveryTitle,
          contentType,
          subject: subject.trim(),
          body: body.trim(),
          templateId,
          templateVariables: Object.keys(templateVars).length > 0 ? templateVars : null,
          projectId: projectId === "NONE" ? null : projectId,
          destinationIds: selectedDestinationIds,
          requireApproval,
        });
        if (!res.success) {
          notify.error(res.error ?? "Failed to dispatch delivery");
          return;
        }
        notify.success(
          requireApproval
            ? "Delivery queued for approval. Track it in Delivery History."
            : "Delivery sent. Track progress in Delivery History.",
        );
        setComposerOpen(false);
        setDeliveryFilter("ALL");
        setDeliveryTypeFilter("ALL");
        setDeliverySearch("");
        setActiveTab("deliveries");
        return;
      }

      const isoRunAt = new Date(runAtLocal).toISOString();
      const timeOfDay = runAtLocal.slice(11, 16) || "09:00";

      const res = await createScheduleAction({
        title: deliveryTitle,
        contentType,
        subject: subject.trim(),
        body: body.trim(),
        templateId,
        templateVariables: Object.keys(templateVars).length > 0 ? templateVars : null,
        projectId: projectId === "NONE" ? null : projectId,
        destinationIds: selectedDestinationIds,
        frequency,
        status: "ACTIVE",
        timezone,
        runAt: isoRunAt,
        timeOfDay,
        weekdays: frequency === "WEEKLY" ? weekdays : [],
        dayOfMonth: frequency === "MONTHLY" ? dayOfMonth : null,
        intervalDays: frequency === "CUSTOM" ? intervalDays : null,
        requireApproval,
        sendNow: false,
      });

      if (!res.success) {
        notify.error(res.error ?? "Failed to create schedule");
        return;
      }
      notify.success(
        requireApproval
          ? "Schedule created. First run needs approval."
          : "Schedule created. Next run is shown in Schedules.",
      );
      setComposerOpen(false);
      setActiveTab("schedules");
    });
  }

  function handleComposerNext() {
    if (composerStep === 1) {
      if (!subject.trim() || !body.trim()) {
        notify.error("Subject and message body are required.");
        return;
      }
      setComposerStep(2);
      return;
    }
    if (composerStep === 2) {
      if (selectedDestinationIds.length === 0) {
        notify.error("Select at least one delivery destination.");
        return;
      }
      setComposerStep(3);
    }
  }

  function handleComposerBack() {
    setComposerStep((step) => (step === 3 ? 2 : 1));
  }

  function handleAction(
    fn: () => Promise<{ success: boolean; error?: string }>,
    successMsg: string,
  ) {
    startTransition(async () => {
      const res = await fn();
      if (!res.success) {
        notify.error(res.error ?? "Action failed");
        return;
      }
      notify.success(successMsg);
    });
  }

  function openTemplateModal(tpl?: ContentTemplateRecord) {
    if (tpl) {
      setEditingTemplateId(tpl.id);
      setTplName(tpl.name);
      setTplDesc(tpl.description ?? "");
      setTplType(tpl.contentType);
      setTplSubject(tpl.subjectTemplate);
      setTplBody(tpl.bodyTemplate);
    } else {
      setEditingTemplateId(null);
      setTplName("");
      setTplDesc("");
      setTplType("CUSTOM");
      setTplSubject("");
      setTplBody("");
    }
    setTemplateModalOpen(true);
  }

  function handleSaveTemplate() {
    if (!tplName.trim() || !tplSubject.trim() || !tplBody.trim()) {
      notify.error("Template name, subject, and body are required.");
      return;
    }
    const vars = extractVariables(tplSubject, tplBody);
    startTransition(async () => {
      const payload = {
        name: tplName.trim(),
        description: tplDesc.trim() || null,
        contentType: tplType,
        subjectTemplate: tplSubject.trim(),
        bodyTemplate: tplBody.trim(),
        variables: vars,
      };
      const res = editingTemplateId
        ? await updateTemplateAction(editingTemplateId, payload)
        : await createTemplateAction(payload);
      if (!res.success) {
        notify.error(res.error ?? "Failed to save template");
        return;
      }
      notify.success(editingTemplateId ? "Template updated." : "Template created.");
      setTemplateModalOpen(false);
      setEditingTemplateId(null);
      setTplName("");
      setTplDesc("");
      setTplSubject("");
      setTplBody("");
    });
  }

  function openRuleWizard(existingRule?: AutomationRuleRecord) {
    setRuleStep(1);
    if (existingRule) {
      setEditingRuleId(existingRule.id);
      setRuleName(existingRule.name);
      const pid = existingRule.project?.id ?? defaultRuleProjectId;
      setRuleProjectId(pid);
      setRuleEvent(existingRule.eventType);
      const cond = existingRule.conditions ?? {};
      setRuleRepoId(typeof cond.repositoryId === "string" ? cond.repositoryId : "ALL");
      setRuleBranchCond(typeof cond.branch === "string" ? cond.branch : "ALL");
      setRuleEnvCond(typeof cond.environment === "string" ? cond.environment : "ALL");
      setRuleOnlyFailure(
        FAILURE_FILTER_EVENTS.has(existingRule.eventType) && Boolean(cond.onlyOnFailure),
      );
      setRuleContentType(existingRule.contentType);
      setRuleSubject(existingRule.subjectTemplate);
      setRuleBody(existingRule.bodyTemplate);
      setRuleRequireApproval(existingRule.requireApproval);
      setRuleDestinationIds(existingRule.destinations.map((d) => d.destination.id));
    } else {
      const pid = defaultRuleProjectId;
      const defaults = getRuleDefaultsForEvent("PR_MERGED");
      setEditingRuleId(null);
      setRuleName("");
      setRuleProjectId(pid);
      setRuleEvent("PR_MERGED");
      const firstRepo = initialData.projects.find((p) => p.id === pid)?.repositories?.[0];
      setRuleRepoId(firstRepo?.id ?? "ALL");
      setRuleBranchCond("ALL");
      setRuleEnvCond("ALL");
      setRuleOnlyFailure(false);
      setRuleContentType(defaults.contentType);
      setRuleSubject(defaults.subject);
      setRuleBody(defaults.body);
      setRuleRequireApproval(false);
      setRuleDestinationIds(
        activeDestinations
          .filter(
            (d) =>
              d.projectId === pid ||
              (!d.projectId && (d.isDefault || d.channelType === "DASHBOARD")),
          )
          .map((d) => d.id),
      );
    }
    setRuleModalOpen(true);
  }

  function handleRuleProjectChange(nextProjectId: string) {
    setRuleProjectId(nextProjectId);
    const proj = initialData.projects.find((p) => p.id === nextProjectId);
    const nextRepoId = proj?.repositories?.[0]?.id ?? "ALL";
    setRuleRepoId(nextRepoId);
    setRuleBranchCond("ALL");
    setRuleDestinationIds(
      activeDestinations
        .filter(
          (d) =>
            d.projectId === nextProjectId ||
            (!d.projectId && (d.isDefault || d.channelType === "DASHBOARD")),
        )
        .map((d) => d.id),
    );
  }

  function handleRuleRepoChange(nextRepoId: string) {
    setRuleRepoId(nextRepoId);
    const nextBranches = getProjectBranchOptions(selectedRuleProject, nextRepoId);
    if (
      ruleBranchCond &&
      ruleBranchCond !== "ALL" &&
      !nextBranches.some((b) => b.name === ruleBranchCond)
    ) {
      setRuleBranchCond("ALL");
    }
  }

  function handleRuleEventChange(nextEvent: AutomationEventType) {
    setRuleEvent(nextEvent);
    if (!GITHUB_AUTOMATION_EVENTS.has(nextEvent)) {
      setRuleBranchCond("ALL");
    }
    if (!DEPLOYMENT_AUTOMATION_EVENTS.has(nextEvent)) {
      setRuleEnvCond("ALL");
    }
    if (!FAILURE_FILTER_EVENTS.has(nextEvent)) {
      setRuleOnlyFailure(false);
    }
    if (!editingRuleId) {
      const defaults = getRuleDefaultsForEvent(nextEvent);
      setRuleContentType(defaults.contentType);
      setRuleSubject(defaults.subject);
      setRuleBody(defaults.body);
    }
  }

  function handleRuleStepNext() {
    if (ruleStep === 1) {
      if (!ruleProjectId) {
        notify.error("Select a project for this automation rule.");
        return;
      }
      if (!ruleName.trim()) {
        notify.error("Enter a rule name.");
        return;
      }
      setRuleStep(2);
      return;
    }
    if (ruleStep === 2) {
      if (!ruleSubject.trim() || !ruleBody.trim()) {
        notify.error("Subject and notification message are required.");
        return;
      }
      setRuleStep(3);
    }
  }

  function handleSaveRule() {
    if (!ruleProjectId || !ruleName.trim() || !ruleSubject.trim() || !ruleBody.trim()) {
      notify.error("Project, rule name, subject, and message are required.");
      return;
    }
    if (ruleDestinationIds.length === 0) {
      notify.error("Select at least one destination channel.");
      return;
    }

    const isGithubEvent = GITHUB_AUTOMATION_EVENTS.has(ruleEvent);
    const isDeploymentEvent = DEPLOYMENT_AUTOMATION_EVENTS.has(ruleEvent);
    const supportsFailureToggle = FAILURE_FILTER_EVENTS.has(ruleEvent);
    const isAzureEvent = AZURE_AUTOMATION_EVENTS.has(ruleEvent);
    const azureConnId =
      isAzureEvent && selectedRuleProject?.azureConnection?.id
        ? selectedRuleProject.azureConnection.id
        : undefined;

    const cleanBranch = ruleBranchCond && ruleBranchCond !== "ALL" ? ruleBranchCond.trim() : "";
    const cleanEnv = ruleEnvCond && ruleEnvCond !== "ALL" ? ruleEnvCond.trim() : "";

    const conditions = {
      ...(isGithubEvent && ruleRepoId !== "ALL" ? { repositoryId: ruleRepoId } : {}),
      ...(azureConnId ? { azureConnectionId: azureConnId } : {}),
      ...(isGithubEvent && cleanBranch ? { branch: cleanBranch } : {}),
      ...(isDeploymentEvent && cleanEnv ? { environment: cleanEnv } : {}),
      ...(supportsFailureToggle && ruleOnlyFailure ? { onlyOnFailure: true } : {}),
    };

    const payload = {
      name: ruleName.trim(),
      eventType: ruleEvent,
      isActive: true,
      conditions: Object.keys(conditions).length > 0 ? conditions : null,
      contentType: ruleContentType,
      subjectTemplate: ruleSubject.trim(),
      bodyTemplate: ruleBody.trim(),
      projectId: ruleProjectId,
      destinationIds: ruleDestinationIds,
      requireApproval: ruleRequireApproval,
    };

    startTransition(async () => {
      const res = editingRuleId
        ? await updateAutomationRuleAction(editingRuleId, payload)
        : await createAutomationRuleAction(payload);
      if (!res.success) {
        notify.error(res.error ?? "Failed to save automation rule");
        return;
      }
      notify.success(editingRuleId ? "Automation rule updated." : "Automation rule created.");
      setRuleModalOpen(false);
    });
  }

  function openEventTester(rule?: AutomationRuleRecord) {
    if (rule) {
      const pid = rule.project?.id ?? defaultRuleProjectId;
      const proj = initialData.projects.find((p) => p.id === pid);
      const cond = rule.conditions ?? {};
      const rId =
        typeof cond.repositoryId === "string"
          ? cond.repositoryId
          : (proj?.repositories?.[0]?.id ?? "ALL");
      const branchOpts = getProjectBranchOptions(proj, rId);
      const defaultBranch =
        typeof cond.branch === "string" && cond.branch
          ? cond.branch
          : (branchOpts[0]?.name ?? "main");

      setSimEventType(rule.eventType);
      setSimProjectId(pid);
      setSimRepoId(rId);
      setSimBranch(defaultBranch);
      setSimEnvironment(
        typeof cond.environment === "string" && cond.environment
          ? cond.environment
          : "production",
      );
      setSimStatus(
        cond.onlyOnFailure || rule.eventType === "DEPLOYMENT_FAILED"
          ? "failed"
          : getDefaultStatusForEvent(rule.eventType),
      );
      setSimSummary(`Test run for rule "${rule.name}".`);
    } else {
      const pid = defaultRuleProjectId;
      const proj = initialData.projects.find((p) => p.id === pid);
      const firstRepo = proj?.repositories?.[0];
      setSimEventType("PR_MERGED");
      setSimProjectId(pid);
      setSimRepoId(firstRepo?.id ?? "ALL");
      setSimBranch(firstRepo?.defaultBranch ?? "main");
      setSimEnvironment("production");
      setSimStatus("succeeded");
      setSimSummary("Sample engineering event verification.");
    }
    setEventModalOpen(true);
  }

  function handleSimProjectChange(pid: string) {
    setSimProjectId(pid);
    const proj = initialData.projects.find((p) => p.id === pid);
    const firstRepo = proj?.repositories?.[0];
    setSimRepoId(firstRepo?.id ?? "ALL");
    const branches = getProjectBranchOptions(proj, firstRepo?.id ?? "ALL");
    setSimBranch(branches[0]?.name ?? "main");
  }

  function handleSimRepoChange(rId: string) {
    setSimRepoId(rId);
    const branches = getProjectBranchOptions(simProject, rId);
    if (branches.length > 0 && !branches.some((b) => b.name === simBranch)) {
      setSimBranch(branches[0].name);
    }
  }

  function handleSimEventChange(nextEvent: AutomationEventType) {
    setSimEventType(nextEvent);
    setSimStatus(getDefaultStatusForEvent(nextEvent));
  }

  function handleSimulateEvent() {
    if (!simProjectId) {
      notify.error("Select a project to test rules against.");
      return;
    }
    startTransition(async () => {
      const proj = initialData.projects.find((p) => p.id === simProjectId);
      const repo = simProjectRepos.find((r) => r.id === simRepoId);
      const resolvedBranch =
        simBranch && simBranch !== "ALL"
          ? simBranch.trim()
          : (repo?.defaultBranch ?? simBranchOptions[0]?.name ?? "main");
      const resolvedStatus = FAILURE_FILTER_EVENTS.has(simEventType)
        ? simStatus
        : getDefaultStatusForEvent(simEventType);

      const res = await triggerAutomationEventAction({
        eventType: simEventType,
        projectId: simProjectId,
        context: {
          ProjectName: proj?.name ?? "ENG-OPS",
          ...(GITHUB_AUTOMATION_EVENTS.has(simEventType) && repo
            ? { repositoryId: repo.id, Repository: repo.fullName }
            : {}),
          ...(AZURE_AUTOMATION_EVENTS.has(simEventType) && proj?.azureConnection
            ? {
                azureConnectionId: proj.azureConnection.id,
                AzureBoard: `${proj.azureConnection.organization}/${proj.azureConnection.azureProject}`,
              }
            : {}),
          ...(GITHUB_AUTOMATION_EVENTS.has(simEventType)
            ? { branch: resolvedBranch, Branch: resolvedBranch }
            : {}),
          ...(DEPLOYMENT_AUTOMATION_EVENTS.has(simEventType)
            ? { environment: simEnvironment === "ALL" ? "production" : simEnvironment }
            : {}),
          status: resolvedStatus,
          prTitle: "Automated Engineering Update",
          Version: "v1.0.0-test",
          summary: simSummary.trim() || "Triggered via automation test runner",
          error: simSummary.trim() || "Check logs for details",
        },
      });
      if (!res.success) {
        notify.error(res.error ?? "Failed to test event");
        return;
      }
      const matched = res.data?.matchedRules ?? 0;
      if (matched > 0) {
        notify.success(`Triggered ${matched} automation rule(s). Track delivery in Delivery History.`);
        setEventModalOpen(false);
        setActiveTab("deliveries");
      } else {
        notify.error("No active automation rules matched these conditions.");
      }
    });
  }

  function handleCreateDestination() {
    if (!destName.trim()) {
      notify.error("Destination name is required.");
      return;
    }
    const emails = destEmails
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const cc = destCc
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (destChannel === "EMAIL" && emails.length === 0) {
      notify.error("Provide at least one email address.");
      return;
    }

    startTransition(async () => {
      const res = await createDestinationAction({
        name: destName.trim(),
        channelType: destChannel,
        emailRecipients: emails,
        ccRecipients: cc,
        teamsWebhookUrl: destWebhook.trim() || null,
        teamsTeamName: destTeamName.trim() || null,
        teamsChannelName: destChannelName.trim() || null,
        projectId: destProjectId === "NONE" ? null : destProjectId,
      });
      if (!res.success) {
        notify.error(res.error ?? "Failed to create destination");
        return;
      }
      const created = res.data as { id?: string } | undefined;
      const visibleForCurrentProject =
        projectId === "NONE" || destProjectId === "NONE" || destProjectId === projectId;
      if (created?.id && visibleForCurrentProject) {
        setSelectedDestinationIds((prev) =>
          prev.includes(created.id as string) ? prev : [...prev, created.id as string],
        );
      }
      notify.success(
        composerOpen
          ? "Destination added and selected for this delivery."
          : "Destination added.",
      );
      setDestModalOpen(false);
      setDestName("");
      setDestEmails("");
      setDestCc("");
      setDestWebhook("");
      setDestTeamName("");
      setDestChannelName("");
      setDestProjectId("NONE");
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scheduling & Delivery"
        description="Schedule engineering updates, release notes, and event alerts across Email, Microsoft Teams, and the dashboard."
        actions={
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => setHowItWorksOpen(true)}
              title="How Scheduling & Delivery works"
              aria-label="How Scheduling & Delivery works"
            >
              <Info className="h-4 w-4" />
            </Button>
            {canEdit && (
              <Button size="sm" onClick={() => openComposer(false)} disabled={isPending}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Delivery
              </Button>
            )}
          </div>
        }
      />

      {/* Shared Underline Tab Bar */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabKey)}>
        <TabsList>
          {TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <MetricStrip
            items={[
              { label: "Active Schedules", value: initialData.stats.activeSchedules },
              { label: "Active Rules", value: initialData.stats.activeRules },
              {
                label: "Delivered",
                value: initialData.stats.sentDeliveries,
                tone: "success",
              },
              {
                label: "Pending Approval / Failed",
                value: initialData.stats.awaitingApproval + initialData.stats.failedDeliveries,
              },
            ]}
          />

          {initialData.stats.totalSchedules === 0 && initialData.executions.length === 0 && (
            <div className="rounded-[10px] border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    New here? Send or schedule an update in 3 steps
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Everything happens in one form - you can even add a destination without leaving
                    it.
                  </p>
                </div>
                {canEdit && (
                  <Button size="sm" onClick={() => openComposer(false)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Create first delivery
                  </Button>
                )}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                        {item.step}
                      </span>
                      <span className="text-xs font-medium text-foreground">{item.title}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border/60 pb-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Channels:</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  initialData.providerStatus.emailReady ? "bg-status-success" : "bg-status-warning"
                }`}
              />
              Email (
              {initialData.providerStatus.activeEmailProvider === "RESEND"
                ? "Resend Active"
                : initialData.providerStatus.activeEmailProvider === "SMTP"
                  ? "SMTP Active"
                  : !initialData.providerStatus.smtpConfigured &&
                      !initialData.providerStatus.resendConfigured
                    ? "Not Available"
                    : "Disabled in Settings"}
              )
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  initialData.providerStatus.teamsWebhookConfigured ||
                  initialData.destinations.some(
                    (d) => d.channelType === "MICROSOFT_TEAMS" && Boolean(d.teamsWebhookUrl),
                  )
                    ? "bg-status-success"
                    : "bg-status-warning"
                }`}
              />
              Microsoft Teams
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-status-success" />
              Dashboard Log
            </span>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Upcoming Schedules</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("schedules")}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  View all
                </button>
              </div>
              <HairlineList>
                {initialData.schedules.filter((s) => s.status === "ACTIVE").length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">No active schedules yet.</p>
                ) : (
                  initialData.schedules
                    .filter((s) => s.status === "ACTIVE")
                    .slice(0, 5)
                    .map((sch) => (
                      <div key={sch.id} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {sch.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {FREQUENCY_LABELS[sch.frequency]} ·{" "}
                            {formatDateTime(sch.nextRunAt, sch.timezone)}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {sch.destinations.length} dest
                        </span>
                      </div>
                    ))
                )}
              </HairlineList>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Deliveries</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("deliveries")}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  View history
                </button>
              </div>
              <HairlineList>
                {initialData.executions.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">No deliveries recorded yet.</p>
                ) : (
                  initialData.executions.slice(0, 5).map((exec) => (
                    <div
                      key={exec.id}
                      onClick={() => setSelectedExecution(exec)}
                      className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{exec.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {exec.sentCount}/{exec.totalDestinations} sent ·{" "}
                          {formatDateTime(exec.createdAt)}
                        </p>
                      </div>
                      <DeliveryStatusBadge status={exec.status} />
                    </div>
                  ))
                )}
              </HairlineList>
            </div>
          </div>
        </div>
      )}

      {/* SCHEDULES */}
      {activeTab === "schedules" && (
        <div className="space-y-3">
          {initialData.schedules.length === 0 ? (
            <EmptySection
              icon={CalendarClock}
              title="No schedules yet"
              description="Automate daily updates, weekly reports, or release notes with timezone control."
              action={
                canEdit ? (
                  <Button size="sm" onClick={() => openComposer(false)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New Schedule
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <HairlineList>
              {initialData.schedules.map((sch) => (
                <div
                  key={sch.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{sch.title}</span>
                      <ScheduleStatusBadge status={sch.status} />
                      <span className="text-xs text-muted-foreground">
                        {CONTENT_TYPE_LABELS[sch.contentType]}
                      </span>
                      {sch.project && (
                        <Badge variant="secondary" className="text-[11px]">
                          {sch.project.code}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{sch.subject}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {FREQUENCY_LABELS[sch.frequency]} · {sch.timezone}
                      </span>
                      <span>Next: {formatDateTime(sch.nextRunAt, sch.timezone)}</span>
                      <span>{sch.destinations.map((d) => d.destination.name).join(", ")}</span>
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Send this schedule now"
                        aria-label="Send this schedule now"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(
                            () => runScheduleNowAction(sch.id),
                            "Schedule dispatched now. Check Delivery History for progress.",
                          )
                        }
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        Run now
                      </Button>
                      {sch.status === "ACTIVE" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Pause schedule"
                          aria-label="Pause schedule"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(() => pauseScheduleAction(sch.id), "Schedule paused.")
                          }
                        >
                          <Pause className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        sch.status === "PAUSED" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Resume schedule"
                            aria-label="Resume schedule"
                            disabled={isPending}
                            onClick={() =>
                              handleAction(
                                () => resumeScheduleAction(sch.id),
                                "Schedule resumed.",
                              )
                            }
                          >
                            <Play className="h-3.5 w-3.5" />
                          </Button>
                        )
                      )}
                      {sch.frequency !== "ONCE" && sch.status === "ACTIVE" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Skip next occurrence"
                          aria-label="Skip next occurrence"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(
                              () => skipNextScheduleAction(sch.id),
                              "Skipped next occurrence.",
                            )
                          }
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Duplicate as draft"
                        aria-label="Duplicate as draft"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(
                            () => duplicateScheduleAction(sch.id),
                            "Schedule duplicated as draft.",
                          )
                        }
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Delete schedule"
                        aria-label="Delete schedule"
                        className="text-rose-600 hover:text-rose-700"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() => deleteScheduleAction(sch.id), "Schedule deleted.")
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </div>
      )}

      {/* AUTOMATION RULES */}
      {activeTab === "rules" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Automatically notify channels when engineering events occur.
            </p>
            {canEdit && (
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openEventTester()}>
                  <Zap className="mr-1.5 h-3.5 w-3.5" />
                  Test Event
                </Button>
                <Button size="sm" onClick={() => openRuleWizard()}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  New Rule
                </Button>
              </div>
            )}
          </div>

          {initialData.automationRules.length === 0 ? (
            <EmptySection
              icon={Zap}
              title="No automation rules yet"
              description="Trigger deliveries on PR Merged, Deployment Failed, Ticket Ready for QA, or Security Scan Completed."
            />
          ) : (
            <HairlineList>
              {initialData.automationRules.map((rule) => {
                const cond = rule.conditions ?? {};
                const matchedProject = initialData.projects.find((p) => p.id === rule.project?.id);
                const matchedRepo =
                  typeof cond.repositoryId === "string"
                    ? matchedProject?.repositories?.find((r) => r.id === cond.repositoryId)
                    : null;
                const hasAzureCond = typeof cond.azureConnectionId === "string";

                return (
                <div
                  key={rule.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{rule.name}</span>
                      <Badge variant={rule.isActive ? "default" : "secondary"} className="text-[11px]">
                        {rule.isActive ? "Active" : "Paused"}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {EVENT_TYPE_LABELS[rule.eventType]}
                      </Badge>
                      {rule.project && (
                        <Badge variant="secondary" className="text-[11px]">
                          {rule.project.code}
                        </Badge>
                      )}
                      {matchedRepo && (
                        <Badge variant="outline" className="gap-1 font-mono text-[10.5px]">
                          <GitBranch className="h-3 w-3" />
                          {matchedRepo.fullName}
                        </Badge>
                      )}
                      {hasAzureCond && matchedProject?.azureConnection && (
                        <Badge variant="outline" className="text-[10.5px]">
                          Azure: {matchedProject.azureConnection.azureProject}
                        </Badge>
                      )}
                      {typeof cond.branch === "string" && cond.branch && (
                        <Badge variant="outline" className="font-mono text-[10.5px]">
                          branch: {cond.branch}
                        </Badge>
                      )}
                      {typeof cond.environment === "string" && cond.environment && (
                        <Badge variant="outline" className="text-[10.5px]">
                          env: {cond.environment}
                        </Badge>
                      )}
                      {FAILURE_FILTER_EVENTS.has(rule.eventType) && cond.onlyOnFailure === true && (
                        <Badge variant="secondary" className="text-[10.5px]">
                          Failures only
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{rule.subjectTemplate}</p>
                    <p className="text-xs text-muted-foreground">
                      {rule.destinations.map((d) => d.destination.name).join(", ")} · Triggered{" "}
                      {rule.triggerCount} time(s)
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openEventTester(rule)}
                        title="Test this rule"
                      >
                        <Play className="mr-1 h-3.5 w-3.5" />
                        Test
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openRuleWizard(rule)}
                        title="Edit rule"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(
                            () => toggleAutomationRuleAction(rule.id, !rule.isActive),
                            rule.isActive ? "Rule paused." : "Rule activated.",
                          )
                        }
                      >
                        {rule.isActive ? "Pause" : "Activate"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() => deleteAutomationRuleAction(rule.id), "Rule deleted.")
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
                );
              })}
            </HairlineList>
          )}
        </div>
      )}

      {/* DELIVERY HISTORY */}
      {activeTab === "deliveries" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {["ALL", "SENT", "FAILED", "AWAITING_APPROVAL"].map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant={deliveryFilter === status ? "secondary" : "ghost"}
                  onClick={() => setDeliveryFilter(status)}
                >
                  {status.replace(/_/g, " ")}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={deliverySearch}
                  onChange={(e) => setDeliverySearch(e.target.value)}
                  placeholder="Search history..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Select value={deliveryTypeFilter} onValueChange={setDeliveryTypeFilter}>
                <SelectTrigger className="h-8 w-44 min-w-0 text-xs [&>span]:truncate">
                  <SelectValue placeholder="All content types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Content Types</SelectItem>
                  {Object.entries(CONTENT_TYPE_LABELS).map(([val, label]) => (
                    <SelectItem key={val} value={val}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredExecutions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              No delivery executions match the current filter.
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background">
              {filteredExecutions.map((exec) => (
                <div
                  key={exec.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div
                    className="min-w-0 flex-1 cursor-pointer space-y-1"
                    onClick={() => setSelectedExecution(exec)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{exec.title}</span>
                      <DeliveryStatusBadge status={exec.status} />
                      <span className="text-xs text-muted-foreground">{exec.triggerMode}</span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{exec.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {exec.sentCount}/{exec.totalDestinations} delivered ·{" "}
                      {formatDateTime(exec.createdAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => setSelectedExecution(exec)}>
                      Details
                    </Button>
                    {exec.status === "AWAITING_APPROVAL" && canApprove && (
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(
                            () => approveDeliveryAction(exec.id),
                            "Delivery approved and dispatched.",
                          )
                        }
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Approve
                      </Button>
                    )}
                    {(exec.status === "FAILED" ||
                      exec.status === "PARTIALLY_FAILED" ||
                      exec.status === "RETRY_SCHEDULED") &&
                      canEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(() => retryDeliveryAction(exec.id), "Retry triggered.")
                          }
                        >
                          <RefreshCw className="mr-1 h-3.5 w-3.5" />
                          Retry
                        </Button>
                      )}
                    {(exec.status === "QUEUED" ||
                      exec.status === "AWAITING_APPROVAL" ||
                      exec.status === "RETRY_SCHEDULED") &&
                      canEdit && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(
                              () => cancelDeliveryAction(exec.id),
                              "Delivery cancelled.",
                            )
                          }
                        >
                          <XCircle className="h-3.5 w-3.5 text-rose-500" />
                        </Button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TEMPLATES */}
      {activeTab === "templates" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Templates automatically load when you pick a matching Content Type.
            </p>
            {canEdit && (
              <Button size="sm" onClick={() => openTemplateModal()}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Template
              </Button>
            )}
          </div>

          <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background">
            {initialData.templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{tpl.name}</span>
                    <Badge variant="outline" className="text-[11px]">
                      {CONTENT_TYPE_LABELS[tpl.contentType]}
                    </Badge>
                    {tpl.isSystem && (
                      <Badge variant="secondary" className="text-[11px]">
                        Starter
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {tpl.description ?? tpl.subjectTemplate}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="outline" onClick={() => openComposer(false, tpl)}>
                      Use
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openTemplateModal(tpl)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!tpl.isSystem && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() => deleteTemplateAction(tpl.id), "Template deleted.")
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DESTINATIONS (GROUPED BY PROJECT) */}
      {activeTab === "destinations" && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Group Teams channels and Email lists by project for one-click multi-channel
              delivery.
            </p>
            {canEdit && (
              <Button size="sm" onClick={() => openDestinationModal("NONE")}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Destination
              </Button>
            )}
          </div>

          <div className="space-y-5">
            {destinationsByProjectGroup.map((group) => (
              <div key={group.key} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
                <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background">
                  {group.items.map((dest) => (
                    <div
                      key={dest.id}
                      className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <ChannelIcon channel={dest.channelType} />
                          <span className="truncate text-sm font-medium text-foreground">
                            {dest.name}
                          </span>
                          <Badge
                            variant={dest.isActive ? "outline" : "secondary"}
                            className="shrink-0 text-[11px]"
                          >
                            {dest.isActive ? "Active" : "Disabled"}
                          </Badge>
                        </div>
                        <p className="break-all text-xs leading-relaxed text-muted-foreground line-clamp-2">
                          {dest.channelType === "EMAIL"
                            ? dest.emailRecipients.join(", ")
                            : dest.channelType === "MICROSOFT_TEAMS"
                              ? `${dest.teamsTeamName ?? "Teams"} / ${dest.teamsChannelName ?? (dest.teamsWebhookUrl ? "Webhook Connected" : "Simulated")}`
                              : dest.description ?? "Internal Dashboard Record"}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() =>
                              handleAction(
                                () => toggleDestinationActiveAction(dest.id, !dest.isActive),
                                dest.isActive ? "Destination disabled." : "Destination enabled.",
                              )
                            }
                          >
                            {dest.isActive ? "Disable" : "Enable"}
                          </Button>
                          {!dest.isDefault && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-rose-600"
                              disabled={isPending}
                              onClick={() =>
                                handleAction(
                                  () => deleteDestinationAction(dest.id),
                                  "Destination deleted.",
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HOW IT WORKS */}
      <Dialog open={howItWorksOpen} onOpenChange={setHowItWorksOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>How Scheduling &amp; Delivery works</DialogTitle>
            <DialogDescription>
              Everything happens in one form - you can add destinations without leaving it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="flex gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {item.step}
                </span>
                <div>
                  <p className="text-xs font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    {item.text}
                  </p>
                </div>
              </div>
            ))}
            <p className="pt-1 text-[11px] leading-relaxed text-muted-foreground">
              Tips: <strong>Schedule</strong> supports one-time or repeating updates with timezone
              control. Use <strong>Automation Rules</strong> to notify destinations automatically
              when engineering events occur.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHowItWorksOpen(false)}>
              Close
            </Button>
            {canEdit && (
              <Button
                type="button"
                onClick={() => {
                  setHowItWorksOpen(false);
                  openComposer(false);
                }}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Delivery
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* UNIFIED DELIVERY COMPOSER (SEND NOW OR SCHEDULE) */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="inset-x-0 mx-auto flex h-[680px] max-h-[92vh] w-full translate-x-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="relative shrink-0 overflow-hidden border-b border-border/60 bg-gradient-to-r from-brand/[0.05] via-transparent to-transparent px-6 py-4">
            <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pr-8">
              <div className="min-w-0 space-y-0.5">
                <DialogTitle className="text-lg font-semibold tracking-tight">
                  New delivery
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {composerStep === 1
                    ? "Write the update you want to send."
                    : composerStep === 2
                      ? "Pick where this update should go."
                      : "Choose when it goes out."}
                </DialogDescription>
              </div>
              <ol className="flex items-center gap-4">
                {COMPOSER_STEPS.map((step) => {
                  const done = composerStep > step.id;
                  const active = composerStep === step.id;
                  return (
                    <li key={step.id} className="flex items-center gap-1.5">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold transition-all ${
                          active
                            ? "bg-brand text-brand-foreground shadow-sm ring-[3px] ring-brand/15"
                            : done
                              ? "bg-brand/10 text-brand-text ring-1 ring-brand/15"
                              : "border border-border bg-card text-muted-foreground/70"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : step.id}
                      </span>
                      <span
                        className={`text-[11px] ${
                          active
                            ? "font-semibold text-foreground"
                            : done
                              ? "font-medium text-foreground/75"
                              : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {composerStep === 1 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-5 duration-200">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0 space-y-2">
                    <Label className="text-[13px] font-medium text-foreground">Content type</Label>
                    <Select
                      value={contentType}
                      onValueChange={(v) =>
                        applyContentTypeTemplate(v as DeliveryContentType, true)
                      }
                    >
                      <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(CONTENT_TYPE_LABELS).map(([val, label]) => (
                          <SelectItem key={val} value={val}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="min-w-0 space-y-2">
                    <Label className="text-[13px] font-medium text-foreground">Project</Label>
                    <Select value={projectId} onValueChange={handleComposerProjectChange}>
                      <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                        <SelectValue placeholder="Company-wide" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">Company-wide</SelectItem>
                        {initialData.projects.map((p) => (
                          <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                            {p.name} ({p.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-[13px] font-medium text-foreground">Subject</Label>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Weekly engineering update"
                    className="h-9 rounded-xl bg-card px-3"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[13px] font-medium text-foreground">Message</Label>
                  <Textarea
                    rows={9}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Write your update, release notes, or paste AI-generated MOM..."
                    className="min-h-[220px] rounded-xl bg-card px-3 py-2.5 leading-relaxed"
                  />
                </div>
              </div>
            )}

            {composerStep === 2 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 duration-200">
                <DestinationPickerGrid
                  selectedProjectId={projectId === "NONE" ? null : projectId}
                  selectedProjectName={selectedComposerProjectName}
                  activeDestinations={activeDestinations}
                  selectedIds={selectedDestinationIds}
                  onToggle={toggleDestination}
                  onSelectAll={setSelectedDestinationIds}
                  onClearAll={() => setSelectedDestinationIds([])}
                  onAddDestination={() => openDestinationModal(projectId)}
                  canEdit={canEdit}
                />
              </div>
            )}

            {composerStep === 3 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-5 duration-200">
                <div className="grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={isAdHocMode}
                    onClick={() => setIsAdHocMode(true)}
                    className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                      isAdHocMode
                        ? "border-brand bg-brand/5 shadow-sm ring-1 ring-brand/20"
                        : "border-border bg-card hover:border-foreground/20 hover:bg-muted/30 hover:shadow-sm"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isAdHocMode ? "bg-brand/10 text-brand-text" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Send className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-foreground">
                        Send now
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                        Deliver once, right away.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={!isAdHocMode}
                    onClick={() => setIsAdHocMode(false)}
                    className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                      !isAdHocMode
                        ? "border-brand bg-brand/5 shadow-sm ring-1 ring-brand/20"
                        : "border-border bg-card hover:border-foreground/20 hover:bg-muted/30 hover:shadow-sm"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        !isAdHocMode ? "bg-brand/10 text-brand-text" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <CalendarClock className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-foreground">
                        Schedule
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                        Start later or repeat it.
                      </span>
                    </span>
                  </button>
                </div>

                {!isAdHocMode && (
                  <div className="space-y-4 rounded-2xl border border-border/70 bg-muted/20 p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="min-w-0 space-y-2">
                        <Label className="text-[13px] font-medium text-foreground">Frequency</Label>
                        <Select
                          value={frequency}
                          onValueChange={(v) => setFrequency(v as ScheduleFrequency)}
                        >
                          <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(FREQUENCY_LABELS).map(([val, label]) => (
                              <SelectItem key={val} value={val}>
                                {label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="min-w-0 space-y-2">
                        <Label className="text-[13px] font-medium text-foreground">Timezone</Label>
                        <Select value={timezone} onValueChange={setTimezone}>
                          <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TIMEZONE_OPTIONS.map((tz) => (
                              <SelectItem key={tz} value={tz}>
                                {tz}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <Label className="text-[13px] font-medium text-foreground">First run</Label>
                      <Input
                        type="datetime-local"
                        value={runAtLocal}
                        onChange={(e) => setRunAtLocal(e.target.value)}
                        className="h-9 rounded-xl bg-card px-3"
                      />
                    </div>

                    {frequency === "WEEKLY" && (
                      <div className="flex flex-wrap items-center gap-2">
                        {WEEKDAY_OPTIONS.map((d) => (
                          <Button
                            key={d.value}
                            type="button"
                            variant={weekdays.includes(d.value) ? "default" : "outline"}
                            className="h-8 rounded-lg px-3 text-xs"
                            onClick={() => toggleWeekday(d.value)}
                          >
                            {d.label}
                          </Button>
                        ))}
                      </div>
                    )}

                    {frequency === "MONTHLY" && (
                      <div className="max-w-[180px] space-y-2">
                        <Label className="text-[13px] font-medium text-foreground">
                          Day of month
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={31}
                          value={dayOfMonth}
                          onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
                          className="h-9 rounded-xl bg-card px-3"
                        />
                      </div>
                    )}

                    {frequency === "CUSTOM" && (
                      <div className="max-w-[180px] space-y-2">
                        <Label className="text-[13px] font-medium text-foreground">
                          Repeat every N days
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={365}
                          value={intervalDays}
                          onChange={(e) => setIntervalDays(Number(e.target.value) || 2)}
                          className="h-9 rounded-xl bg-card px-3"
                        />
                      </div>
                    )}
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border/70 bg-card px-4 py-3.5">
                  <span className="flex items-center gap-2.5 text-[13px] text-foreground">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    Require approval before sending
                  </span>
                  <input
                    type="checkbox"
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </div>
            )}
          </div>

          <DialogFooter className="flex shrink-0 flex-row items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:justify-between">
            <div>
              {composerStep > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleComposerBack}
                  className="h-9 rounded-xl px-3.5 text-[13px] text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back
                </Button>
              ) : (
                <span className="pl-1 text-xs text-muted-foreground">Step 1 of 3</span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setComposerOpen(false)}
                className="h-9 rounded-xl px-3.5 text-[13px] text-muted-foreground hover:text-foreground"
              >
                Cancel
              </Button>
              {composerStep < 3 ? (
                <Button
                  type="button"
                  onClick={handleComposerNext}
                  className="h-9 rounded-xl px-4 text-[13px]"
                >
                  Continue
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={handleSubmitComposer}
                  className="h-9 rounded-xl px-4 text-[13px]"
                >
                  {isPending ? (
                    "Working..."
                  ) : isAdHocMode ? (
                    <>
                      <Send className="mr-1.5 h-4 w-4" />
                      Send now
                    </>
                  ) : (
                    <>
                      <CalendarClock className="mr-1.5 h-4 w-4" />
                      Schedule delivery
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE / EDIT TEMPLATE MODAL */}
      <Dialog open={templateModalOpen} onOpenChange={setTemplateModalOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingTemplateId ? "Edit Template" : "New Template"}</DialogTitle>
            <DialogDescription>
              Linked to a Content Type so it loads automatically in the composer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Name</Label>
                <Input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Sprint Summary"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Content Type</Label>
                <Select
                  value={tplType}
                  onValueChange={(v) => setTplType(v as DeliveryContentType)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CONTENT_TYPE_LABELS).map(([val, label]) => (
                      <SelectItem key={val} value={val}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Subject</Label>
              <Input
                value={tplSubject}
                onChange={(e) => setTplSubject(e.target.value)}
                placeholder="[{{ProjectName}}] Summary - {{Date}}"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Body</Label>
              <Textarea
                rows={5}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                placeholder="## Highlights&#10;{{Highlights}}"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleSaveTemplate}>
              {editingTemplateId ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3-STEP AUTOMATION RULE WIZARD (MIRRORS NEW DELIVERY) */}
      <Dialog open={ruleModalOpen} onOpenChange={setRuleModalOpen}>
        <DialogContent className="inset-x-0 mx-auto flex max-h-[90vh] w-full translate-x-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="relative shrink-0 overflow-hidden border-b border-border/60 bg-gradient-to-r from-brand/[0.05] via-transparent to-transparent px-6 py-4">
            <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pr-8">
              <div className="min-w-0 space-y-0.5">
                <DialogTitle className="text-lg font-semibold tracking-tight">
                  {editingRuleId ? "Edit automation rule" : "New automation rule"}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {ruleStep === 1
                    ? "Choose a project, trigger event, and matching source."
                    : ruleStep === 2
                      ? "Set the content type, subject, and notification message."
                      : "Pick project or company-wide channels to notify."}
                </DialogDescription>
              </div>
              <ol className="flex items-center gap-4">
                {RULE_STEPS.map((step) => {
                  const done = ruleStep > step.id;
                  const active = ruleStep === step.id;
                  return (
                    <li key={step.id} className="flex items-center gap-1.5">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold transition-all ${
                          active
                            ? "bg-brand text-brand-foreground shadow-sm ring-[3px] ring-brand/15"
                            : done
                              ? "bg-brand/10 text-brand-text ring-1 ring-brand/15"
                              : "border border-border bg-card text-muted-foreground/70"
                        }`}
                      >
                        {done ? <Check className="h-3.5 w-3.5" /> : step.id}
                      </span>
                      <span
                        className={`text-[11px] ${
                          active
                            ? "font-semibold text-foreground"
                            : done
                              ? "font-medium text-foreground/75"
                              : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {ruleStep === 1 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-4 duration-200">
                {initialData.projects.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
                    <FolderKanban className="h-6 w-6 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">
                      Create a Project first so automation rules can connect to your repositories and boards.
                    </p>
                    <Button size="sm" asChild>
                      <Link href="/projects">Open Projects</Link>
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="min-w-0 space-y-1.5">
                        <Label className="text-[13px] font-medium text-foreground">Project</Label>
                        <Select value={ruleProjectId} onValueChange={handleRuleProjectChange}>
                          <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                            <SelectValue placeholder="Choose project" />
                          </SelectTrigger>
                          <SelectContent>
                            {initialData.projects.map((p) => (
                              <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                                {p.name} ({p.code})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <Label className="text-[13px] font-medium text-foreground">Rule name</Label>
                        <Input
                          value={ruleName}
                          onChange={(e) => setRuleName(e.target.value)}
                          placeholder="e.g., Main Branch Merge Alert"
                          className="h-9 rounded-xl bg-card px-3"
                        />
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <Label className="text-[13px] font-medium text-foreground">Trigger event</Label>
                      <Select
                        value={ruleEvent}
                        onValueChange={(v) => handleRuleEventChange(v as AutomationEventType)}
                      >
                        <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CONNECTED_RULE_EVENTS.map((val) => (
                            <SelectItem key={val} value={val}>
                              {EVENT_TYPE_LABELS[val]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {GITHUB_AUTOMATION_EVENTS.has(ruleEvent) && (
                      <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Connected GitHub Repository
                          </span>
                          {selectedRuleProject && selectedRuleRepos.length === 0 && (
                            <Link
                              href={`/projects/${selectedRuleProject.id}`}
                              className="text-xs font-medium text-brand-text hover:underline"
                            >
                              Connect repository →
                            </Link>
                          )}
                        </div>

                        {selectedRuleRepos.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No GitHub repositories linked to {selectedRuleProject?.name ?? "this project"} yet.
                          </p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="min-w-0 space-y-1.5">
                              <Label className="text-xs text-muted-foreground">Repository</Label>
                              <Select value={ruleRepoId} onValueChange={handleRuleRepoChange}>
                                <SelectTrigger className="w-full min-w-0 rounded-xl bg-card font-mono text-xs data-[size=default]:h-9 [&>span]:truncate">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ALL">All repositories in project</SelectItem>
                                  {selectedRuleRepos.map((repo) => (
                                    <SelectItem key={repo.id} value={repo.id}>
                                      {repo.fullName}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="min-w-0 space-y-1.5">
                              <Label className="text-xs text-muted-foreground">Branch</Label>
                              <Select
                                value={ruleBranchCond || "ALL"}
                                onValueChange={(v) => setRuleBranchCond(v)}
                              >
                                <SelectTrigger className="w-full min-w-0 rounded-xl bg-card font-mono text-xs data-[size=default]:h-9 [&>span]:truncate">
                                  <SelectValue placeholder="All branches" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="ALL">All branches</SelectItem>
                                  {ruleBranchOptions.map((b) => (
                                    <SelectItem key={b.name} value={b.name}>
                                      {b.name}
                                      {b.isDefault ? " (default)" : ""}
                                    </SelectItem>
                                  ))}
                                  {ruleBranchCond &&
                                    ruleBranchCond !== "ALL" &&
                                    !ruleBranchOptions.some((b) => b.name === ruleBranchCond) && (
                                      <SelectItem value={ruleBranchCond}>
                                        {ruleBranchCond}
                                      </SelectItem>
                                    )}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {AZURE_AUTOMATION_EVENTS.has(ruleEvent) && (
                      <div className="space-y-1.5 rounded-2xl border border-border/70 bg-muted/20 p-4 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            Connected Azure Boards Project
                          </span>
                          {selectedRuleProject && !selectedRuleProject.azureConnection && (
                            <Link
                              href={`/projects/${selectedRuleProject.id}`}
                              className="font-medium text-brand-text hover:underline"
                            >
                              Connect Azure Board →
                            </Link>
                          )}
                        </div>
                        {selectedRuleProject?.azureConnection ? (
                          <p className="text-muted-foreground">
                            Listening to{" "}
                            <span className="font-mono font-medium text-foreground">
                              {selectedRuleProject.azureConnection.organization} /{" "}
                              {selectedRuleProject.azureConnection.azureProject}
                            </span>{" "}
                            for work items moving to Ready for QA.
                          </p>
                        ) : (
                          <p className="text-muted-foreground">
                            No Azure DevOps board connected to {selectedRuleProject?.name ?? "this project"} yet.
                          </p>
                        )}
                      </div>
                    )}

                    {DEPLOYMENT_AUTOMATION_EVENTS.has(ruleEvent) && (
                      <div className="min-w-0 space-y-1.5">
                        <Label className="text-xs text-muted-foreground">
                          Environment filter (optional)
                        </Label>
                        <Select
                          value={ruleEnvCond || "ALL"}
                          onValueChange={(v) => setRuleEnvCond(v)}
                        >
                          <SelectTrigger className="w-full min-w-0 rounded-xl bg-card text-xs data-[size=default]:h-9">
                            <SelectValue placeholder="Any environment" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ALL">Any environment</SelectItem>
                            {ENVIRONMENT_OPTIONS.map((env) => (
                              <SelectItem key={env} value={env}>
                                {env}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {FAILURE_FILTER_EVENTS.has(ruleEvent) && (
                      <button
                        type="button"
                        onClick={() => setRuleOnlyFailure((v) => !v)}
                        className={`flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 text-xs transition-colors ${
                          ruleOnlyFailure
                            ? "border-destructive/40 bg-destructive/10 font-medium text-destructive"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span>Only trigger when QA execution fails</span>
                        <span>{ruleOnlyFailure ? "✓ Enabled" : "All outcomes"}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {ruleStep === 2 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-4 duration-200">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label className="text-[13px] font-medium text-foreground">Content type</Label>
                    <Select
                      value={ruleContentType}
                      onValueChange={(v) => setRuleContentType(v as DeliveryContentType)}
                    >
                      <SelectTrigger className="w-full min-w-0 rounded-xl bg-card data-[size=default]:h-9 [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(CONTENT_TYPE_LABELS).map(([val, label]) => (
                          <SelectItem key={val} value={val}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <Label className="text-[13px] font-medium text-foreground">Subject</Label>
                    <Input
                      value={ruleSubject}
                      onChange={(e) => setRuleSubject(e.target.value)}
                      className="h-9 rounded-xl bg-card px-3"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[13px] font-medium text-foreground">Message</Label>
                  <Textarea
                    rows={7}
                    value={ruleBody}
                    onChange={(e) => setRuleBody(e.target.value)}
                    className="min-h-[170px] rounded-xl bg-card px-3 py-2.5 leading-relaxed"
                  />
                </div>
              </div>
            )}

            {ruleStep === 3 && (
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-4 duration-200">
                <DestinationPickerGrid
                  selectedProjectId={ruleProjectId || null}
                  selectedProjectName={selectedRuleProject?.name}
                  activeDestinations={activeDestinations}
                  selectedIds={ruleDestinationIds}
                  onToggle={(destId) =>
                    setRuleDestinationIds((prev) =>
                      prev.includes(destId)
                        ? prev.filter((x) => x !== destId)
                        : [...prev, destId],
                    )
                  }
                  onSelectAll={setRuleDestinationIds}
                  onClearAll={() => setRuleDestinationIds([])}
                  onAddDestination={() => openDestinationModal(ruleProjectId)}
                  canEdit={canEdit}
                />

                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border/70 bg-card px-4 py-3">
                  <span className="flex items-center gap-2.5 text-[13px] text-foreground">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    Require approval before sending
                  </span>
                  <input
                    type="checkbox"
                    checked={ruleRequireApproval}
                    onChange={(e) => setRuleRequireApproval(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </div>
            )}
          </div>

          <DialogFooter className="flex shrink-0 flex-row items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-6 py-3.5 sm:justify-between">
            <div>
              {ruleStep > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRuleStep((s) => (s > 1 ? ((s - 1) as 1 | 2) : 1))}
                  className="h-9 rounded-xl px-3.5 text-[13px] text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Back
                </Button>
              ) : (
                <span className="pl-1 text-xs text-muted-foreground">Step 1 of 3</span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRuleModalOpen(false)}
                className="h-9 rounded-xl px-3.5 text-[13px] text-muted-foreground hover:text-foreground"
              >
                Cancel
              </Button>
              {ruleStep < 3 ? (
                <Button
                  type="button"
                  onClick={handleRuleStepNext}
                  className="h-9 rounded-xl px-4 text-[13px]"
                >
                  Continue
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={handleSaveRule}
                  className="h-9 rounded-xl px-4 text-[13px]"
                >
                  {isPending ? "Saving..." : editingRuleId ? "Save Changes" : "Save Rule"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TEST EVENT MODAL */}
      <Dialog open={eventModalOpen} onOpenChange={setEventModalOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Test Automation Event</DialogTitle>
            <DialogDescription>
              Simulate an event for a project and verify which rules trigger and deliver to your channels.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs font-medium">Trigger event</Label>
                <Select
                  value={simEventType}
                  onValueChange={(v) => handleSimEventChange(v as AutomationEventType)}
                >
                  <SelectTrigger className="w-full min-w-0 rounded-xl [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONNECTED_RULE_EVENTS.map((val) => (
                      <SelectItem key={val} value={val}>
                        {EVENT_TYPE_LABELS[val]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs font-medium">Project</Label>
                <Select value={simProjectId} onValueChange={handleSimProjectChange}>
                  <SelectTrigger className="w-full min-w-0 rounded-xl [&>span]:truncate">
                    <SelectValue placeholder="Choose project" />
                  </SelectTrigger>
                  <SelectContent>
                    {initialData.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                        {p.name} ({p.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {GITHUB_AUTOMATION_EVENTS.has(simEventType) && simProjectRepos.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Repository</Label>
                  <Select value={simRepoId} onValueChange={handleSimRepoChange}>
                    <SelectTrigger className="w-full min-w-0 rounded-xl font-mono text-xs [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {simProjectRepos.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Branch</Label>
                  <Select value={simBranch} onValueChange={setSimBranch}>
                    <SelectTrigger className="w-full min-w-0 rounded-xl font-mono text-xs [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {simBranchOptions.map((b) => (
                        <SelectItem key={b.name} value={b.name}>
                          {b.name}
                          {b.isDefault ? " (default)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {AZURE_AUTOMATION_EVENTS.has(simEventType) && (
              <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                {simProject?.azureConnection ? (
                  <>
                    Azure Board:{" "}
                    <span className="font-mono font-medium text-foreground">
                      {simProject.azureConnection.organization} /{" "}
                      {simProject.azureConnection.azureProject}
                    </span>
                  </>
                ) : (
                  "This project does not have a connected Azure Board yet."
                )}
              </div>
            )}

            {DEPLOYMENT_AUTOMATION_EVENTS.has(simEventType) && (
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Environment</Label>
                <Select value={simEnvironment} onValueChange={setSimEnvironment}>
                  <SelectTrigger className="w-full min-w-0 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENVIRONMENT_OPTIONS.map((env) => (
                      <SelectItem key={env} value={env}>
                        {env}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {FAILURE_FILTER_EVENTS.has(simEventType) && (
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Execution outcome</Label>
                <Select value={simStatus} onValueChange={setSimStatus}>
                  <SelectTrigger className="w-full min-w-0 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="passed">Passed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Sample summary</Label>
              <Input
                value={simSummary}
                onChange={(e) => setSimSummary(e.target.value)}
                placeholder="Summary shown in the test notification"
                className="h-9 rounded-xl"
              />
            </div>

            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 text-xs">
              {simRuleMatchPreview.matched.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="font-medium text-status-success">
                    Ready: {simRuleMatchPreview.matched.length} active rule(s) will trigger
                  </p>
                  <ul className="space-y-1 text-muted-foreground">
                    {simRuleMatchPreview.matched.map((r) => (
                      <li key={r.id} className="truncate">
                        • <span className="font-medium text-foreground">{r.name}</span> →{" "}
                        {r.destinations.map((d) => d.destination.name).join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-medium text-status-warning">
                    No active rules currently match these filters
                  </p>
                  {simRuleMatchPreview.skipped.length > 0 ? (
                    <ul className="space-y-0.5 text-[11px] text-muted-foreground">
                      {simRuleMatchPreview.skipped.slice(0, 3).map((s) => (
                        <li key={s.name}>
                          • {s.name}: {s.reason}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Create an active rule for this project and event first.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEventModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={isPending || !simProjectId || simRuleMatchPreview.matched.length === 0}
              onClick={handleSimulateEvent}
            >
              <Play className="mr-1.5 h-3.5 w-3.5" />
              Run Test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE DESTINATION MODAL */}
      <Dialog open={destModalOpen} onOpenChange={setDestModalOpen}>
        <DialogContent className="w-full sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Destination</DialogTitle>
          </DialogHeader>

          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
              {[
                {
                  type: "MICROSOFT_TEAMS" as DeliveryChannelType,
                  label: "Teams",
                  icon: <MessageSquare className="h-3.5 w-3.5" />,
                },
                {
                  type: "EMAIL" as DeliveryChannelType,
                  label: "Email",
                  icon: <Mail className="h-3.5 w-3.5" />,
                },
                {
                  type: "DASHBOARD" as DeliveryChannelType,
                  label: "Dashboard",
                  icon: <FileText className="h-3.5 w-3.5" />,
                },
              ].map((opt) => {
                const selected = destChannel === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDestChannel(opt.type)}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      selected
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Name</Label>
              <Input
                value={destName}
                onChange={(e) => setDestName(e.target.value)}
                placeholder={
                  destChannel === "MICROSOFT_TEAMS"
                    ? "Releases Channel"
                    : destChannel === "EMAIL"
                      ? "Client Stakeholders"
                      : "Sprint Updates Log"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Project</Label>
              <Select value={destProjectId} onValueChange={setDestProjectId}>
                <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Company-wide</SelectItem>
                  {initialData.projects.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {destChannel === "MICROSOFT_TEAMS" && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Webhook URL <span className="font-normal">(optional)</span>
                  </Label>
                  <Input
                    value={destWebhook}
                    onChange={(e) => setDestWebhook(e.target.value)}
                    placeholder="https://...logic.azure.com/..."
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Leave empty to simulate delivery.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Team</Label>
                    <Input
                      value={destTeamName}
                      onChange={(e) => setDestTeamName(e.target.value)}
                      placeholder="Engineering"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Channel</Label>
                    <Input
                      value={destChannelName}
                      onChange={(e) => setDestChannelName(e.target.value)}
                      placeholder="Releases"
                    />
                  </div>
                </div>
              </>
            )}

            {destChannel === "EMAIL" && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Recipients</Label>
                  <Textarea
                    rows={3}
                    value={destEmails}
                    onChange={(e) => setDestEmails(e.target.value)}
                    placeholder="client@acme.com, pm@company.com"
                    className="min-w-0 break-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    CC <span className="font-normal">(optional)</span>
                  </Label>
                  <Input
                    value={destCc}
                    onChange={(e) => setDestCc(e.target.value)}
                    placeholder="lead@company.com"
                  />
                </div>
              </>
            )}

            {destChannel === "DASHBOARD" && (
              <p className="text-xs text-muted-foreground">
                Updates appear in the internal delivery log.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDestModalOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={isPending} onClick={handleCreateDestination}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EXECUTION DETAILS MODAL */}
      <Dialog
        open={Boolean(selectedExecution)}
        onOpenChange={(open) => !open && setSelectedExecution(null)}
      >
        <DialogContent className="max-h-[85vh] w-full overflow-y-auto sm:max-w-2xl">
          {selectedExecution && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <DialogTitle>{selectedExecution.title}</DialogTitle>
                  <DeliveryStatusBadge status={selectedExecution.status} />
                </div>
                <DialogDescription>{selectedExecution.subject}</DialogDescription>
              </DialogHeader>
              <div className="min-w-0 space-y-4">
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 text-xs">
                  {selectedExecution.renderedBody}
                </pre>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Per-Destination Attempts
                  </p>
                  {selectedExecution.attempts.map((att) => (
                    <div
                      key={att.id}
                      className="flex flex-col gap-1 rounded-md border border-border p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-medium text-foreground">
                          <ChannelIcon channel={att.channelType} />
                          {att.destinationName}
                          <span className="text-muted-foreground">
                            (Attempt #{att.attemptNumber})
                          </span>
                        </div>
                        <DeliveryStatusBadge status={att.status} />
                      </div>
                      {att.providerResponse && (
                        <p className="text-emerald-600 dark:text-emerald-400">
                          {att.providerResponse}
                        </p>
                      )}
                      {att.errorMessage && (
                        <p className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {att.errorMessage}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
