import type {
  ActivityAction,
  DecisionStatus,
  MilestoneStatus,
  ModuleStatus,
  Priority,
  ReleaseStatus,
  RequirementStatus,
  RequirementType,
  TaskHierarchyType,
  TaskStatus,
  WorkflowStatus,
} from "@/generated/prisma/enums";

export const MODULE_STATUS_LABELS: Record<ModuleStatus, string> = {
  PROPOSED: "Proposed",
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  COMPLETED: "Completed",
  ON_HOLD: "On Hold",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

export const RELEASE_STATUS_LABELS: Record<ReleaseStatus, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  ON_HOLD: "On Hold",
};

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  DELAYED: "Delayed",
};

export const REQUIREMENT_STATUS_LABELS: Record<RequirementStatus, string> = {
  DRAFT: "Draft",
  PROPOSED: "Proposed",
  APPROVED: "Approved",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
};

export const REQUIREMENT_TYPE_LABELS: Record<RequirementType, string> = {
  FUNCTIONAL: "Functional",
  NON_FUNCTIONAL: "Non-Functional",
  TECHNICAL: "Technical",
  SECURITY: "Security",
  INFRASTRUCTURE: "Infrastructure",
  INTEGRATION: "Integration",
  UX_UI: "UX/UI",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  BACKLOG: "Backlog",
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  COMPLETED: "Completed",
};

export const TASK_HIERARCHY_LABELS: Record<TaskHierarchyType, string> = {
  EPIC: "Epic",
  FEATURE: "Feature",
  STORY: "Story",
  TASK: "Task",
  SUBTASK: "Subtask",
};

export const DECISION_STATUS_LABELS: Record<DecisionStatus, string> = {
  PROPOSED: "Proposed",
  UNDER_DISCUSSION: "Under Discussion",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
};

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  UNDER_REVIEW: "Under Review",
  ARCHIVED: "Archived",
};

export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  MODULE_CREATED: "Module created",
  MODULE_UPDATED: "Module updated",
  SUBMODULE_CREATED: "Submodule added",
  SUBMODULE_UPDATED: "Submodule updated",
  SUBMODULE_DELETED: "Submodule removed",
  REQUIREMENT_CREATED: "Requirement created",
  REQUIREMENT_UPDATED: "Requirement updated",
  TASK_CREATED: "Task created",
  TASK_UPDATED: "Task updated",
  TASK_COMPLETED: "Task completed",
  TASK_DELETED: "Task deleted",
  ROADMAP_UPDATED: "Roadmap updated",
  MILESTONE_COMPLETED: "Milestone completed",
  DOCUMENTATION_CREATED: "Documentation created",
  DOCUMENTATION_UPDATED: "Documentation updated",
  DECISION_RECORDED: "Decision recorded",
  TEAM_MEMBER_UPDATED: "Team member updated",
  IDEA_CREATED: "Idea submitted",
  WORKFLOW_CREATED: "Workflow documented",
};

export function formatShortDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diffSeconds = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSeconds < 60) return "just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatShortDate(d);
}
