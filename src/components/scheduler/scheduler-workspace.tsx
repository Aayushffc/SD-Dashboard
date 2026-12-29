"use client";

import { useMemo, useState, useTransition } from "react";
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

const COMPOSER_STEPS = [
  { id: 1, label: "Content" },
  { id: 2, label: "Send to" },
  { id: 3, label: "When" },
] as const;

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

  const visibleDestinations = useMemo(() => {
    if (projectId === "NONE") return activeDestinations;
    return activeDestinations.filter((d) => d.projectId === projectId);
  }, [activeDestinations, projectId]);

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
        activeDestinations.filter((d) => d.projectId === nextProjectId).map((d) => d.id),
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
              <div className="animate-in fade-in-0 slide-in-from-right-1 space-y-4 duration-200">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-[13px] font-medium text-foreground">Destinations</Label>
                    {selectedDestinationIds.length > 0 && (
                      <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-[11px] font-medium text-brand-text">
                        {selectedDestinationIds.length} selected
                      </span>
                    )}
                  </div>
                  {projectId !== "NONE" &&
                    projectGroupedDestinations.projectChannels.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDestinationIds(
                            projectGroupedDestinations.projectChannels.map((d) => d.id),
                          )
                        }
                        className="cursor-pointer text-xs font-medium text-brand-text hover:underline"
                      >
                        Select all
                      </button>
                    )}
                </div>

                {visibleDestinations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-12 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Plus className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-foreground">
                        {activeDestinations.length === 0
                          ? "No destinations yet"
                          : "No destinations for this project"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {activeDestinations.length === 0
                          ? "Add an email list, Teams channel, or dashboard log."
                          : "Add one for this project or switch to Company-wide."}
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-1 h-9 rounded-xl px-4"
                        onClick={() => openDestinationModal(projectId)}
                      >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Add destination
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {visibleDestinations.map((dest) => {
                      const selected = selectedDestinationIds.includes(dest.id);
                      const channelLabel =
                        dest.channelType === "EMAIL"
                          ? "Email"
                          : dest.channelType === "MICROSOFT_TEAMS"
                            ? "Microsoft Teams"
                            : "Dashboard";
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
                          onClick={() => toggleDestination(dest.id)}
                          aria-pressed={selected}
                          className={`group flex min-h-[66px] cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                            selected
                              ? "border-brand bg-brand/5 shadow-sm ring-1 ring-brand/20"
                              : "border-border bg-card hover:border-foreground/20 hover:bg-muted/30 hover:shadow-sm"
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${channelTint}`}
                          >
                            <ChannelIcon channel={dest.channelType} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-foreground">
                              {dest.name}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                              {channelLabel}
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
                    })}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openDestinationModal(projectId)}
                        className="flex min-h-[66px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border bg-background px-3.5 py-3 text-xs font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand-text"
                      >
                        <Plus className="h-4 w-4" />
                        Add destination
                      </button>
                    )}
                  </div>
                )}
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

      {/* CREATE AUTOMATION RULE MODAL */}
      <Dialog open={ruleModalOpen} onOpenChange={setRuleModalOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Automation Rule</DialogTitle>
            <DialogDescription>
              Automatically send updates to selected channels when engineering events occur.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* 1. Trigger & Filters */}
            <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                1 · When Event Occurs
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="min-w-0 space-y-1 sm:col-span-3">
                  <Label className="text-xs text-muted-foreground">Rule Name</Label>
                  <Input
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="e.g., Main Branch Merge Alert"
                    className="bg-background/70"
                  />
                </div>
                <div className="min-w-0 space-y-1 sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">Trigger Event</Label>
                  <Select
                    value={ruleEvent}
                    onValueChange={(v) => setRuleEvent(v as AutomationEventType)}
                  >
                    <SelectTrigger className="w-full min-w-0 bg-background/70 [&>span]:truncate">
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
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs text-muted-foreground">Project Scope</Label>
                  <Select value={ruleProjectId} onValueChange={setRuleProjectId}>
                    <SelectTrigger className="w-full min-w-0 bg-background/70 [&>span]:truncate">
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

              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowRuleConditions((v) => !v)}
                  className="cursor-pointer text-xs font-medium text-brand-text hover:underline"
                >
                  {showRuleConditions
                    ? "− Hide optional filters"
                    : "+ Add branch / environment filters"}
                </button>
                {showRuleConditions && (
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    <Input
                      value={ruleBranchCond}
                      onChange={(e) => setRuleBranchCond(e.target.value)}
                      placeholder="Branch (e.g. main)"
                      className="h-8 bg-background/70 text-xs"
                    />
                    <Input
                      value={ruleEnvCond}
                      onChange={(e) => setRuleEnvCond(e.target.value)}
                      placeholder="Env (e.g. production)"
                      className="h-8 bg-background/70 text-xs"
                    />
                    <Input
                      value={ruleSeverityCond}
                      onChange={(e) => setRuleSeverityCond(e.target.value)}
                      placeholder="Severity (e.g. high)"
                      className="h-8 bg-background/70 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setRuleOnlyFailure((v) => !v)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 justify-self-start rounded-md border px-2.5 py-1 text-xs transition-colors sm:col-span-3 ${
                        ruleOnlyFailure
                          ? "border-destructive/40 bg-destructive/10 font-medium text-destructive"
                          : "border-border bg-background/60 text-muted-foreground"
                      }`}
                    >
                      {ruleOnlyFailure ? "✓ " : ""}Only trigger on failure status
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Delivery Channels */}
            <div className="space-y-2.5 rounded-lg border border-border/70 bg-muted/20 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  2 · Notify Destinations
                </p>
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {ruleDestinationIds.length} selected
                </span>
              </div>

              {activeDestinations.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No active Email or Teams destinations configured yet.
                </p>
              ) : (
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
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                          selected
                            ? "border-brand/40 bg-brand-subtle font-medium text-foreground"
                            : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <ChannelIcon channel={dest.channelType} />
                        <span>{dest.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Message Template */}
            <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  3 · Message Content
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  {["ProjectName", "Branch", "Version", "Repository"].map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() =>
                        setRuleBody((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}{{${token}}}`)
                      }
                      className="cursor-pointer rounded border border-border bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      +{`{{${token}}}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1">
                  <Label className="text-xs text-muted-foreground">Content Type</Label>
                  <Select
                    value={ruleContentType}
                    onValueChange={(v) => setRuleContentType(v as DeliveryContentType)}
                  >
                    <SelectTrigger className="w-full min-w-0 bg-background/70 [&>span]:truncate">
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
                  <Label className="text-xs text-muted-foreground">Subject</Label>
                  <Input
                    value={ruleSubject}
                    onChange={(e) => setRuleSubject(e.target.value)}
                    className="bg-background/70"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Message Body</Label>
                <Textarea
                  rows={3}
                  value={ruleBody}
                  onChange={(e) => setRuleBody(e.target.value)}
                  className="bg-background/70"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2 sm:justify-between">
            <button
              type="button"
              onClick={() => setRuleRequireApproval((v) => !v)}
              className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                ruleRequireApproval
                  ? "border-brand/40 bg-brand-subtle font-medium text-brand-text"
                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              {ruleRequireApproval ? "✓ " : ""}Require approval before sending
            </button>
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
        <DialogContent className="w-full sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Destination</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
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
