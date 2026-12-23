import { cn } from "@/lib/utils";
import type {
  DecisionStatus,
  MilestoneStatus,
  ModuleStatus,
  Priority,
  ReleaseStatus,
  RequirementStatus,
  TaskStatus,
  WorkflowStatus,
} from "@/lib/domain-types";
import {
  DECISION_STATUS_LABELS,
  MILESTONE_STATUS_LABELS,
  MODULE_STATUS_LABELS,
  PRIORITY_LABELS,
  RELEASE_STATUS_LABELS,
  REQUIREMENT_STATUS_LABELS,
  TASK_STATUS_LABELS,
  WORKFLOW_STATUS_LABELS,
} from "@/lib/constants";

type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-border bg-muted/60 text-muted-foreground",
  info: "border-status-info/25 bg-status-info/10 text-status-info",
  success: "border-status-success/25 bg-status-success/10 text-status-success",
  warning: "border-status-warning/25 bg-status-warning/10 text-status-warning",
  danger: "border-status-error/25 bg-status-error/10 text-status-error",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-muted-foreground/60",
  info: "bg-status-info",
  success: "bg-status-success",
  warning: "bg-status-warning",
  danger: "bg-status-error",
};

function StatusPill({
  label,
  tone,
  showDot = true,
  className,
}: {
  label: string;
  tone: BadgeTone;
  showDot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      {showDot && <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLASSES[tone])} />}
      {label}
    </span>
  );
}

export function ModuleStatusBadge({ status }: { status: ModuleStatus }) {
  const toneMap: Record<ModuleStatus, BadgeTone> = {
    PROPOSED: "neutral",
    PLANNED: "info",
    IN_PROGRESS: "warning",
    IN_REVIEW: "info",
    COMPLETED: "success",
    ON_HOLD: "danger",
  };
  return <StatusPill label={MODULE_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const toneMap: Record<Priority, BadgeTone> = {
    CRITICAL: "danger",
    HIGH: "warning",
    MEDIUM: "info",
    LOW: "neutral",
  };
  return <StatusPill label={PRIORITY_LABELS[priority]} tone={toneMap[priority]} showDot={false} />;
}

export function ReleaseStatusBadge({ status }: { status: ReleaseStatus }) {
  const toneMap: Record<ReleaseStatus, BadgeTone> = {
    PLANNED: "info",
    IN_PROGRESS: "warning",
    COMPLETED: "success",
    ON_HOLD: "danger",
  };
  return <StatusPill label={RELEASE_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function MilestoneStatusBadge({ status }: { status: MilestoneStatus }) {
  const toneMap: Record<MilestoneStatus, BadgeTone> = {
    NOT_STARTED: "neutral",
    IN_PROGRESS: "warning",
    COMPLETED: "success",
    DELAYED: "danger",
  };
  return <StatusPill label={MILESTONE_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function RequirementStatusBadge({ status }: { status: RequirementStatus }) {
  const toneMap: Record<RequirementStatus, BadgeTone> = {
    DRAFT: "neutral",
    PROPOSED: "info",
    APPROVED: "success",
    IN_PROGRESS: "warning",
    COMPLETED: "success",
    REJECTED: "danger",
  };
  return <StatusPill label={REQUIREMENT_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const toneMap: Record<TaskStatus, BadgeTone> = {
    BACKLOG: "neutral",
    PLANNED: "info",
    IN_PROGRESS: "warning",
    IN_REVIEW: "info",
    COMPLETED: "success",
  };
  return <StatusPill label={TASK_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function DecisionStatusBadge({ status }: { status: DecisionStatus }) {
  const toneMap: Record<DecisionStatus, BadgeTone> = {
    PROPOSED: "info",
    UNDER_DISCUSSION: "warning",
    APPROVED: "success",
    REJECTED: "danger",
    SUPERSEDED: "neutral",
  };
  return <StatusPill label={DECISION_STATUS_LABELS[status]} tone={toneMap[status]} />;
}

export function WorkflowStatusBadge({ status }: { status: WorkflowStatus }) {
  const toneMap: Record<WorkflowStatus, BadgeTone> = {
    DRAFT: "neutral",
    ACTIVE: "success",
    UNDER_REVIEW: "warning",
    ARCHIVED: "neutral",
  };
  return <StatusPill label={WORKFLOW_STATUS_LABELS[status]} tone={toneMap[status]} />;
}
