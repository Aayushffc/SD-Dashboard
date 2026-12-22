"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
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
import { MetricStrip } from "@/components/shared/metric-strip";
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
  updateTemplateAction,
} from "@/lib/actions/scheduler";
import type {
  AutomationEventType,
  ContentTemplateRecord,
  DeliveryChannelType,
  DeliveryContentType,
  DeliveryExecutionRecord,
  DeliveryStatus,
  ScheduleFrequency,
  ScheduleStatus,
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
  if (channel === "EMAIL") return <Mail className="h-3.5 w-3.5 shrink-0 text-sky-500" />;
  if (channel === "MICROSOFT_TEAMS")
    return <MessageSquare className="h-3.5 w-3.5 shrink-0 text-indigo-500" />;
  return <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
}

function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const styles: Record<ScheduleStatus, string> = {
    ACTIVE: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    PAUSED: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    DRAFT: "bg-muted text-muted-foreground border-border",
    COMPLETED: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30",
    CANCELLED: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
  };
  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {status}
    </Badge>
  );
}

function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const styles: Record<DeliveryStatus, string> = {
    SENT: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    FAILED: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
    PARTIALLY_FAILED: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    RETRY_SCHEDULED: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    AWAITING_APPROVAL: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30",
    PROCESSING: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30",
    QUEUED: "bg-muted text-muted-foreground border-border",
    CANCELLED: "bg-muted text-muted-foreground border-border",
  };
  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {status.replace(/_/g, " ")}
    </Badge>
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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [deliveryFilter, setDeliveryFilter] = useState<string>("ALL");
  const [deliverySearch, setDeliverySearch] = useState("");
  const [deliveryTypeFilter, setDeliveryTypeFilter] = useState<string>("ALL");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const notify = {
    success: (message: string) => setFeedback({ type: "success", message }),
    error: (message: string) => setFeedback({ type: "error", message }),
  };

  // Composer modal (handles Send Now & New Schedule)
  const [composerOpen, setComposerOpen] = useState(false);
  const [isAdHocMode, setIsAdHocMode] = useState(false);
  const [title, setTitle] = useState("");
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
  const [sendNowOnCreate, setSendNowOnCreate] = useState(false);

  // Template modal
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplType, setTplType] = useState<DeliveryContentType>("CUSTOM");
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  // Automation Rule modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [showRuleConditions, setShowRuleConditions] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleEvent, setRuleEvent] = useState<AutomationEventType>("PR_MERGED");
  const [ruleContentType, setRuleContentType] = useState<DeliveryContentType>("RELEASE_NOTES");
  const [ruleSubject, setRuleSubject] = useState("[{{ProjectName}}] PR Merged to {{branch}}");
  const [ruleBody, setRuleBody] = useState(
    "PR **{{prTitle}}** was merged into `{{branch}}`.\n\nSummary: {{summary}}",
  );
  const [ruleProjectId, setRuleProjectId] = useState("NONE");
  const [ruleBranchCond, setRuleBranchCond] = useState("");
  const [ruleEnvCond, setRuleEnvCond] = useState("");
  const [ruleSeverityCond, setRuleSeverityCond] = useState("");
  const [ruleOnlyFailure, setRuleOnlyFailure] = useState(false);
  const [ruleRequireApproval, setRuleRequireApproval] = useState(false);
  const [ruleDestinationIds, setRuleDestinationIds] = useState<string[]>(() =>
    initialData.destinations.filter((d) => d.isDefault && d.isActive).map((d) => d.id),
  );

  // Event simulator modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [simEventType, setSimEventType] = useState<AutomationEventType>("PR_MERGED");
  const [simProjectId, setSimProjectId] = useState("NONE");
  const [simBranch, setSimBranch] = useState("main");
  const [simEnvironment, setSimEnvironment] = useState("production");
  const [simSeverity, setSimSeverity] = useState("high");
  const [simStatus, setSimStatus] = useState("failed");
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

  const projectGroupedDestinations = useMemo(() => {
    const projectChannels =
      projectId !== "NONE" ? activeDestinations.filter((d) => d.projectId === projectId) : [];
    const otherChannels = activeDestinations.filter(
      (d) => projectId === "NONE" || d.projectId !== projectId,
    );
    return { projectChannels, otherChannels };
  }, [activeDestinations, projectId]);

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
      setTitle(match.name);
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
      const projDestIds = activeDestinations
        .filter((d) => d.projectId === nextProjectId)
        .map((d) => d.id);
      if (projDestIds.length > 0) {
        setSelectedDestinationIds(projDestIds);
      }
      const proj = initialData.projects.find((p) => p.id === nextProjectId);
      if (proj) {
        setTemplateVars((prev) => ({ ...prev, ProjectName: proj.name }));
      }
    }
  }

  function openComposer(adHoc: boolean, prefillTemplate?: ContentTemplateRecord) {
    setIsAdHocMode(adHoc);
    setSendNowOnCreate(false);
    setRequireApproval(false);
    if (prefillTemplate) {
      setTemplateId(prefillTemplate.id);
      setContentType(prefillTemplate.contentType);
      setTitle(prefillTemplate.name);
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
    if (!title.trim() || !subject.trim() || !body.trim()) {
      notify.error("Title, subject, and message body are required.");
      return;
    }
    if (selectedDestinationIds.length === 0) {
      notify.error("Select at least one delivery destination.");
      return;
    }

    startTransition(async () => {
      if (isAdHocMode) {
        const res = await triggerAdHocDeliveryAction({
          title: title.trim(),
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
            ? "Delivery queued for approval."
            : "Delivery dispatched to selected destinations.",
        );
        setComposerOpen(false);
        setActiveTab("deliveries");
        router.refresh();
        return;
      }

      const isoRunAt = new Date(runAtLocal).toISOString();
      const timeOfDay = runAtLocal.slice(11, 16) || "09:00";

      const res = await createScheduleAction({
        title: title.trim(),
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
        sendNow: sendNowOnCreate,
      });

      if (!res.success) {
        notify.error(res.error ?? "Failed to create schedule");
        return;
      }
      notify.success(
        sendNowOnCreate ? "Schedule created and dispatched immediately." : "Schedule created.",
      );
      setComposerOpen(false);
      setActiveTab("schedules");
      router.refresh();
    });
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
      router.refresh();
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
      router.refresh();
    });
  }

  function handleCreateRule() {
    if (!ruleName.trim() || !ruleSubject.trim() || !ruleBody.trim()) {
      notify.error("Rule name, subject, and body are required.");
      return;
    }
    if (ruleDestinationIds.length === 0) {
      notify.error("Select at least one destination.");
      return;
    }
    startTransition(async () => {
      const res = await createAutomationRuleAction({
        name: ruleName.trim(),
        eventType: ruleEvent,
        isActive: true,
        conditions: showRuleConditions
          ? {
              ...(ruleBranchCond.trim() ? { branch: ruleBranchCond.trim() } : {}),
              ...(ruleEnvCond.trim() ? { environment: ruleEnvCond.trim() } : {}),
              ...(ruleSeverityCond.trim() ? { severity: ruleSeverityCond.trim() } : {}),
              ...(ruleOnlyFailure ? { onlyOnFailure: true } : {}),
            }
          : null,
        contentType: ruleContentType,
        subjectTemplate: ruleSubject.trim(),
        bodyTemplate: ruleBody.trim(),
        projectId: ruleProjectId === "NONE" ? null : ruleProjectId,
        destinationIds: ruleDestinationIds,
        requireApproval: ruleRequireApproval,
      });
      if (!res.success) {
        notify.error(res.error ?? "Failed to create automation rule");
        return;
      }
      notify.success("Automation rule created.");
      setRuleModalOpen(false);
      setRuleName("");
      router.refresh();
    });
  }

  function handleSimulateEvent() {
    startTransition(async () => {
      const proj = initialData.projects.find((p) => p.id === simProjectId);
      const res = await triggerAutomationEventAction({
        eventType: simEventType,
        projectId: simProjectId === "NONE" ? null : simProjectId,
        context: {
          ProjectName: proj?.name ?? "ENG-OPS",
          branch: simBranch.trim() || "main",
          environment: simEnvironment.trim() || "production",
          severity: simSeverity.trim() || "high",
          status: simStatus.trim() || "failed",
          prTitle: "Automated Engineering Update",
          summary: simSummary.trim() || "Triggered via event evaluator",
          error: simSummary.trim() || "Check logs for details",
        },
      });
      if (!res.success) {
        notify.error(res.error ?? "Failed to evaluate event");
        return;
      }
      const matched = res.data?.matchedRules ?? 0;
      notify.success(
        matched > 0
          ? `Event evaluated: ${matched} rule(s) matched and dispatched.`
          : "Event evaluated: no active rules matched the conditions.",
      );
      setEventModalOpen(false);
      if (matched > 0) setActiveTab("deliveries");
      router.refresh();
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
      notify.success("Destination added.");
      setDestModalOpen(false);
      setDestName("");
      setDestEmails("");
      setDestCc("");
      setDestWebhook("");
      setDestTeamName("");
      setDestChannelName("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Scheduling & Delivery
          </h1>
          <p className="text-sm text-muted-foreground">
            Schedule engineering updates, release notes, and event alerts across Email, Microsoft
            Teams, and the dashboard.
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openComposer(true)}
              disabled={isPending}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Send Now
            </Button>
            <Button size="sm" onClick={() => openComposer(false)} disabled={isPending}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Schedule
            </Button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2 text-xs ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 font-medium opacity-75 hover:opacity-100"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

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

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border/60 pb-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Channels:</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  initialData.providerStatus.smtpConfigured ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              Email ({initialData.providerStatus.smtpConfigured ? "SMTP Connected" : "Simulated"})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  initialData.providerStatus.teamsWebhookConfigured ||
                  initialData.destinations.some(
                    (d) => d.channelType === "MICROSOFT_TEAMS" && Boolean(d.teamsWebhookUrl),
                  )
                    ? "bg-emerald-500"
                    : "bg-amber-500"
                }`}
              />
              Microsoft Teams
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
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
              <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background">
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
              </div>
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
                        disabled={isPending}
                        onClick={() =>
                          handleAction(
                            () => runScheduleNowAction(sch.id),
                            "Schedule dispatched now.",
                          )
                        }
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        Run
                      </Button>
                      {sch.status === "ACTIVE" ? (
                        <Button
                          variant="ghost"
                          size="sm"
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
                        title="Duplicate"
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
                        title="Delete"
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
                <Button variant="outline" size="sm" onClick={() => setEventModalOpen(true)}>
                  <Zap className="mr-1.5 h-3.5 w-3.5" />
                  Test Event
                </Button>
                <Button size="sm" onClick={() => setRuleModalOpen(true)}>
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
              {initialData.automationRules.map((rule) => (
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
              ))}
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
              <Button size="sm" onClick={() => setDestModalOpen(true)}>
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
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <ChannelIcon channel={dest.channelType} />
                          <span className="text-sm font-medium text-foreground">{dest.name}</span>
                          <Badge
                            variant={dest.isActive ? "outline" : "secondary"}
                            className="text-[11px]"
                          >
                            {dest.isActive ? "Active" : "Disabled"}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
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

      {/* CLEAN COMPOSER MODAL (SEND NOW / NEW SCHEDULE) */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto p-6 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{isAdHocMode ? "Send Update" : "New Schedule"}</DialogTitle>
            <DialogDescription>
              Pick a content type and project — matching template and project channels load
              automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            {/* Row 1: Content Type, Project, Title */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Content Type</Label>
                <Select
                  value={contentType}
                  onValueChange={(v) => applyContentTypeTemplate(v as DeliveryContentType, true)}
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

              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Project</Label>
                <Select value={projectId} onValueChange={handleComposerProjectChange}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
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

              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Title</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Weekly Report"
                />
              </div>
            </div>

            {/* Row 2: Subject & Body */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Subject</Label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject line"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Message</Label>
                <Textarea
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your update, release notes, or paste AI-generated MOM..."
                />
              </div>
            </div>

            {/* Row 3: Destinations (grouped cleanly) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">Deliver To</Label>
                {projectId !== "NONE" && projectGroupedDestinations.projectChannels.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDestinationIds(
                        projectGroupedDestinations.projectChannels.map((d) => d.id),
                      )
                    }
                    className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  >
                    Select all project channels
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {activeDestinations.map((dest) => {
                  const selected = selectedDestinationIds.includes(dest.id);
                  const isProjectDest = projectId !== "NONE" && dest.projectId === projectId;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => toggleDestination(dest.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                        selected
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <ChannelIcon channel={dest.channelType} />
                      <span className="max-w-[200px] truncate">{dest.name}</span>
                      {isProjectDest && (
                        <span className="rounded bg-primary/15 px-1 text-[10px] text-primary">
                          Project
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 4: Timing (Only for New Schedule) */}
            {!isAdHocMode && (
              <div className="grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-3">
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Frequency</Label>
                  <Select
                    value={frequency}
                    onValueChange={(v) => setFrequency(v as ScheduleFrequency)}
                  >
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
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

                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Start Date & Time</Label>
                  <Input
                    type="datetime-local"
                    value={runAtLocal}
                    onChange={(e) => setRunAtLocal(e.target.value)}
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Timezone</Label>
                  <Select value={timezone} onValueChange={setTimezone}>
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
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

                {frequency === "WEEKLY" && (
                  <div className="flex flex-wrap items-center gap-1.5 sm:col-span-3">
                    {WEEKDAY_OPTIONS.map((d) => (
                      <Button
                        key={d.value}
                        type="button"
                        size="sm"
                        variant={weekdays.includes(d.value) ? "default" : "outline"}
                        className="h-7 px-2.5 text-xs"
                        onClick={() => toggleWeekday(d.value)}
                      >
                        {d.label}
                      </Button>
                    ))}
                  </div>
                )}

                {frequency === "MONTHLY" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Day of Month</Label>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={dayOfMonth}
                      onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
                    />
                  </div>
                )}

                {frequency === "CUSTOM" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Repeat Every N Days</Label>
                    <Input
                      type="number"
                      min={1}
                      max={365}
                      value={intervalDays}
                      onChange={(e) => setIntervalDays(Number(e.target.value) || 2)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <ShieldCheck className="h-3.5 w-3.5" />
                Require approval
              </label>
              {!isAdHocMode && (
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sendNowOnCreate}
                    onChange={(e) => setSendNowOnCreate(e.target.checked)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  Send first run now
                </label>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setComposerOpen(false)}>
                Cancel
              </Button>
              <Button disabled={isPending} onClick={handleSubmitComposer}>
                {isAdHocMode ? "Send" : "Save Schedule"}
              </Button>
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
                placeholder="[{{ProjectName}}] Summary — {{Date}}"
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

      {/* CREATE AUTOMATION RULE MODAL */}
      <Dialog open={ruleModalOpen} onOpenChange={setRuleModalOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>New Automation Rule</DialogTitle>
            <DialogDescription>
              Notify selected destinations automatically when an engineering event occurs.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Rule Name</Label>
                <Input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Main Branch Merge Alert"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Event</Label>
                <Select
                  value={ruleEvent}
                  onValueChange={(v) => setRuleEvent(v as AutomationEventType)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(EVENT_TYPE_LABELS).map(([val, label]) => (
                      <SelectItem key={val} value={val}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Content Type</Label>
                <Select
                  value={ruleContentType}
                  onValueChange={(v) => setRuleContentType(v as DeliveryContentType)}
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
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Project Scope</Label>
                <Select value={ruleProjectId} onValueChange={setRuleProjectId}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">All Projects</SelectItem>
                    {initialData.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                        {p.name} ({p.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Subject</Label>
              <Input value={ruleSubject} onChange={(e) => setRuleSubject(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Message</Label>
              <Textarea rows={3} value={ruleBody} onChange={(e) => setRuleBody(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Destinations</Label>
              <div className="flex flex-wrap gap-1.5">
                {activeDestinations.map((dest) => {
                  const selected = ruleDestinationIds.includes(dest.id);
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() =>
                        setRuleDestinationIds((prev) =>
                          prev.includes(dest.id)
                            ? prev.filter((x) => x !== dest.id)
                            : [...prev, dest.id],
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                        selected
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      <ChannelIcon channel={dest.channelType} />
                      <span>{dest.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowRuleConditions((v) => !v)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {showRuleConditions ? "− Hide conditions" : "+ Add conditions (branch, env, failure)"}
              </button>
              {showRuleConditions && (
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <Input
                    value={ruleBranchCond}
                    onChange={(e) => setRuleBranchCond(e.target.value)}
                    placeholder="Branch (main)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={ruleEnvCond}
                    onChange={(e) => setRuleEnvCond(e.target.value)}
                    placeholder="Env (production)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={ruleSeverityCond}
                    onChange={(e) => setRuleSeverityCond(e.target.value)}
                    placeholder="Severity (high)"
                    className="h-8 text-xs"
                  />
                  <label className="flex cursor-pointer items-center gap-2 text-xs sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={ruleOnlyFailure}
                      onChange={(e) => setRuleOnlyFailure(e.target.checked)}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    Only trigger on failure status
                  </label>
                </div>
              )}
            </div>
          </div>
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={ruleRequireApproval}
                onChange={(e) => setRuleRequireApproval(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              Require approval
            </label>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setRuleModalOpen(false)}>
                Cancel
              </Button>
              <Button disabled={isPending} onClick={handleCreateRule}>
                Save Rule
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TEST EVENT MODAL */}
      <Dialog open={eventModalOpen} onOpenChange={setEventModalOpen}>
        <DialogContent className="w-full sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Test Event Trigger</DialogTitle>
            <DialogDescription>
              Evaluate active rules against a sample event.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Select
              value={simEventType}
              onValueChange={(v) => setSimEventType(v as AutomationEventType)}
            >
              <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(EVENT_TYPE_LABELS).map(([val, label]) => (
                  <SelectItem key={val} value={val}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={simProjectId} onValueChange={setSimProjectId}>
              <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">All / General</SelectItem>
                {initialData.projects.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="max-w-[300px] truncate">
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={simBranch}
                onChange={(e) => setSimBranch(e.target.value)}
                placeholder="branch"
                className="h-8 text-xs"
              />
              <Input
                value={simEnvironment}
                onChange={(e) => setSimEnvironment(e.target.value)}
                placeholder="environment"
                className="h-8 text-xs"
              />
              <Input
                value={simSeverity}
                onChange={(e) => setSimSeverity(e.target.value)}
                placeholder="severity"
                className="h-8 text-xs"
              />
              <Input
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value)}
                placeholder="status"
                className="h-8 text-xs"
              />
            </div>
            <Textarea
              rows={2}
              value={simSummary}
              onChange={(e) => setSimSummary(e.target.value)}
              placeholder="Summary"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEventModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleSimulateEvent}>
              Trigger
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE DESTINATION MODAL */}
      <Dialog open={destModalOpen} onOpenChange={setDestModalOpen}>
        <DialogContent className="w-full sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add Destination</DialogTitle>
            <DialogDescription>
              Connect a Microsoft Teams channel webhook, Client/Team Email list, or Dashboard stream.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { type: "MICROSOFT_TEAMS" as DeliveryChannelType, label: "Microsoft Teams" },
                { type: "EMAIL" as DeliveryChannelType, label: "Client / Team Email" },
                { type: "DASHBOARD" as DeliveryChannelType, label: "Dashboard Log" },
              ].map((opt) => {
                const selected = destChannel === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setDestChannel(opt.type)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-medium transition-all ${
                      selected
                        ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
                        : "border-border text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Destination Name</Label>
                <Input
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder={
                    destChannel === "MICROSOFT_TEAMS"
                      ? "e.g., Tapsy – Releases Channel"
                      : "e.g., Client Stakeholders"
                  }
                />
              </div>
              <div className="min-w-0 space-y-1.5">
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
            </div>

            {destChannel === "MICROSOFT_TEAMS" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Teams Workflows Webhook URL
                  </Label>
                  <Input
                    value={destWebhook}
                    onChange={(e) => setDestWebhook(e.target.value)}
                    placeholder="https://...powerplatform.com/... or https://...logic.azure.com/..."
                  />
                  <p className="text-[11px] text-muted-foreground">
                    From Teams channel &rarr; Workflows &rarr; Post to a channel when a webhook request is received.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Team Name (optional)</Label>
                    <Input
                      value={destTeamName}
                      onChange={(e) => setDestTeamName(e.target.value)}
                      placeholder="Engineering"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Channel Name (optional)</Label>
                    <Input
                      value={destChannelName}
                      onChange={(e) => setDestChannelName(e.target.value)}
                      placeholder="Releases"
                    />
                  </div>
                </div>
              </div>
            )}

            {destChannel === "EMAIL" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Recipients (To — comma or newline separated)
                  </Label>
                  <Textarea
                    rows={3}
                    value={destEmails}
                    onChange={(e) => setDestEmails(e.target.value)}
                    placeholder="client@acme.com, pm@company.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">CC Recipients (optional)</Label>
                  <Input
                    value={destCc}
                    onChange={(e) => setDestCc(e.target.value)}
                    placeholder="lead@company.com"
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDestModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleCreateDestination}>
              Save Destination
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
              <div className="space-y-4">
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
