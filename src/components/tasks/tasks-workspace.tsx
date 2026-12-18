"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckSquare,
  GripVertical,
  Kanban,
  LayoutList,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PriorityBadge, TaskStatusBadge } from "@/components/shared/status-badge";
import {
  createTaskAction,
  deleteTaskAction,
  updateTaskAction,
  updateTaskStatusAction,
} from "@/lib/actions/tasks";
import {
  PRIORITY_LABELS,
  TASK_HIERARCHY_LABELS,
  TASK_STATUS_LABELS,
  formatShortDate,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Priority, TaskHierarchyType, TaskStatus } from "@/generated/prisma/enums";

export interface TaskWorkspaceItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  implementationNotes: string | null;
  dependenciesNote: string | null;
  hierarchyType: TaskHierarchyType;
  status: TaskStatus;
  priority: Priority;
  dueDate: Date | string | null;
  moduleId: string | null;
  submoduleId: string | null;
  requirementId: string | null;
  milestoneId: string | null;
  assigneeId: string | null;
  module: { id: string; code: string; name: string } | null;
  submodule: { id: string; name: string; moduleId: string } | null;
  requirement: { id: string; code: string; title: string } | null;
  milestone: { id: string; title: string; release: { id: string; code: string } } | null;
  assignee: { id: string; name: string; email: string } | null;
}

export interface TaskModuleOption {
  id: string;
  code: string;
  name: string;
  submodules: { id: string; name: string; moduleId: string }[];
}

interface TasksWorkspaceProps {
  tasks: TaskWorkspaceItem[];
  modules: TaskModuleOption[];
  requirements: { id: string; code: string; title: string; moduleId: string | null }[];
  milestones: { id: string; title: string; release: { id: string; code: string } }[];
  users: { id: string; name: string }[];
  canEdit: boolean;
}

const KANBAN_COLUMNS: { status: TaskStatus; label: string; dotClass: string }[] = [
  { status: "BACKLOG", label: "Backlog", dotClass: "bg-slate-400" },
  { status: "PLANNED", label: "Planned", dotClass: "bg-blue-500" },
  { status: "IN_PROGRESS", label: "In Progress", dotClass: "bg-amber-500" },
  { status: "IN_REVIEW", label: "In Review", dotClass: "bg-indigo-500" },
  { status: "COMPLETED", label: "Completed", dotClass: "bg-emerald-500" },
];

function toDateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function TasksWorkspace({
  tasks: initialTasks,
  modules,
  requirements,
  milestones,
  users,
  canEdit,
}: TasksWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tasks, applyOptimisticStatus] = useOptimistic(
    initialTasks,
    (state, update: { id: string; status: TaskStatus }) =>
      state.map((t) => (t.id === update.id ? { ...t, status: update.status } : t))
  );
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");

  // Filters
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");

  // Drag-and-drop state
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // Create / Edit Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWorkspaceItem | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWorkspaceItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [implementationNotes, setImplementationNotes] = useState("");
  const [dependenciesNote, setDependenciesNote] = useState("");
  const [hierarchyType, setHierarchyType] = useState<TaskHierarchyType>("TASK");
  const [status, setStatus] = useState<TaskStatus>("BACKLOG");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [moduleId, setModuleId] = useState("NONE");
  const [submoduleId, setSubmoduleId] = useState("NONE");
  const [requirementId, setRequirementId] = useState("NONE");
  const [milestoneId, setMilestoneId] = useState("NONE");
  const [assigneeId, setAssigneeId] = useState("NONE");

  const availableSubmodules = useMemo(() => {
    if (moduleId === "NONE") return [];
    return modules.find((m) => m.id === moduleId)?.submodules ?? [];
  }, [modules, moduleId]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (moduleFilter !== "ALL" && t.moduleId !== moduleFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (assigneeFilter !== "ALL" && t.assigneeId !== assigneeFilter) return false;
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q) ||
        (t.module?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [tasks, search, moduleFilter, priorityFilter, assigneeFilter]);

  const summary = useMemo(() => {
    const byStatus = {
      BACKLOG: 0,
      PLANNED: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      COMPLETED: 0,
    };
    for (const t of tasks) {
      byStatus[t.status]++;
    }
    return { total: tasks.length, ...byStatus };
  }, [tasks]);

  function openCreateDialog(defaultStatus: TaskStatus = "BACKLOG") {
    setError(null);
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setImplementationNotes("");
    setDependenciesNote("");
    setHierarchyType("TASK");
    setStatus(defaultStatus);
    setPriority("MEDIUM");
    setDueDate("");
    setModuleId("NONE");
    setSubmoduleId("NONE");
    setRequirementId("NONE");
    setMilestoneId("NONE");
    setAssigneeId("NONE");
    setDialogOpen(true);
  }

  function openEditDialog(task: TaskWorkspaceItem) {
    setError(null);
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description ?? "");
    setImplementationNotes(task.implementationNotes ?? "");
    setDependenciesNote(task.dependenciesNote ?? "");
    setHierarchyType(task.hierarchyType);
    setStatus(task.status);
    setPriority(task.priority);
    setDueDate(toDateInputValue(task.dueDate));
    setModuleId(task.moduleId ?? "NONE");
    setSubmoduleId(task.submoduleId ?? "NONE");
    setRequirementId(task.requirementId ?? "NONE");
    setMilestoneId(task.milestoneId ?? "NONE");
    setAssigneeId(task.assigneeId ?? "NONE");
    setDialogOpen(true);
  }

  function handleModuleSelect(nextModuleId: string) {
    setModuleId(nextModuleId);
    setSubmoduleId("NONE");
  }

  function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        title,
        description: description || null,
        implementationNotes: implementationNotes || null,
        dependenciesNote: dependenciesNote || null,
        hierarchyType,
        status,
        priority,
        dueDate: dueDate || null,
        moduleId: moduleId === "NONE" ? null : moduleId,
        submoduleId: submoduleId === "NONE" ? null : submoduleId,
        requirementId: requirementId === "NONE" ? null : requirementId,
        milestoneId: milestoneId === "NONE" ? null : milestoneId,
        assigneeId: assigneeId === "NONE" ? null : assigneeId,
      };

      const res = editingTask
        ? await updateTaskAction(editingTask.id, payload)
        : await createTaskAction(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setDialogOpen(false);
      router.refresh();
    });
  }

  function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    startTransition(async () => {
      applyOptimisticStatus({ id: taskId, status: nextStatus });
      await updateTaskStatusAction(taskId, nextStatus);
      router.refresh();
    });
  }

  function handleDeleteTask() {
    if (!deletingTask) return;
    startTransition(async () => {
      await deleteTaskAction(deletingTask.id);
      setDeletingTask(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Tasks</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.total}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Backlog &amp; Planned</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.BACKLOG + summary.PLANNED}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">In Progress</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.IN_PROGRESS}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">In Review</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.IN_REVIEW}
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Completed</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.COMPLETED}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 shadow-2xs xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search tasks by code or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-background pl-9 text-sm"
            />
          </div>

          <Select value={moduleFilter} onValueChange={setModuleFilter}>
            <SelectTrigger className="h-9 w-[155px] bg-background text-xs">
              <SelectValue placeholder="Module" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Modules</SelectItem>
              {modules.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Priorities</SelectItem>
              {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
            <SelectTrigger className="h-9 w-[145px] bg-background text-xs">
              <SelectValue placeholder="Assignee" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Assignees</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "kanban"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "list"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutList className="h-3.5 w-3.5" />
              List
            </button>
          </div>
        </div>

        {canEdit && (
          <Button size="sm" className="h-9" onClick={() => openCreateDialog("PLANNED")}>
            <Plus className="mr-1.5 h-4 w-4" />
            Create Task
          </Button>
        )}
      </div>

      {/* View 1: Kanban Board */}
      {viewMode === "kanban" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.status);
            const isOver = dragOverColumn === col.status;

            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  setDragOverColumn(col.status);
                }}
                onDragLeave={() => setDragOverColumn(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverColumn(null);
                  if (!canEdit) return;
                  const droppedId = e.dataTransfer.getData("text/plain") || draggingTaskId;
                  setDraggingTaskId(null);
                  if (droppedId) {
                    const current = tasks.find((t) => t.id === droppedId);
                    if (current && current.status !== col.status) {
                      handleStatusChange(droppedId, col.status);
                    }
                  }
                }}
                className={cn(
                  "flex min-h-[420px] flex-col rounded-lg border bg-muted/35 transition-colors",
                  isOver ? "border-primary/60 bg-muted/70" : "border-border/80"
                )}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between border-b border-border/70 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 rounded-full", col.dotClass)} />
                    <span className="text-xs font-semibold text-foreground">{col.label}</span>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums border border-border/70">
                      {colTasks.length}
                    </span>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openCreateDialog(col.status)}
                      className="rounded p-1 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                      title={`Add task to ${col.label}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Column Cards */}
                <div className="flex-1 space-y-2.5 p-2.5">
                  {colTasks.length === 0 ? (
                    <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-border/70 px-3 text-center text-[11px] text-muted-foreground">
                      {canEdit ? "Drop task here" : "No tasks"}
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          setDraggingTaskId(task.id);
                          e.dataTransfer.setData("text/plain", task.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => {
                          setDraggingTaskId(null);
                          setDragOverColumn(null);
                        }}
                        className={cn(
                          "card-interactive group rounded-md border border-border bg-card p-3 shadow-2xs hover:border-foreground/25 hover:shadow-xs",
                          canEdit && "cursor-grab active:cursor-grabbing",
                          draggingTaskId === task.id && "scale-[0.98] opacity-50"
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            {canEdit && (
                              <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50" />
                            )}
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {task.code}
                            </span>
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {TASK_HIERARCHY_LABELS[task.hierarchyType]}
                            </span>
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => openEditDialog(task)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                aria-label={`Edit ${task.code}`}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTask(task)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                                aria-label={`Delete ${task.code}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p
                          onClick={() => canEdit && openEditDialog(task)}
                          className={cn(
                            "mt-2 text-xs font-medium leading-snug text-foreground",
                            canEdit && "cursor-pointer hover:underline"
                          )}
                        >
                          {task.title}
                        </p>

                        {(task.module || task.milestone) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1">
                            {task.module && (
                              <span className="rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                {task.module.code}
                              </span>
                            )}
                            {task.milestone && (
                              <span className="truncate rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                {task.milestone.release.code}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                          <PriorityBadge priority={task.priority} />

                          <div className="flex items-center gap-2">
                            {task.dueDate && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                {formatShortDate(task.dueDate)}
                              </span>
                            )}
                            {task.assignee && (
                              <span
                                title={task.assignee.name}
                                className="flex h-5 w-5 items-center justify-center rounded-full border border-border bg-muted text-[9px] font-semibold text-foreground"
                              >
                                {getInitials(task.assignee.name)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* View 2: List View */
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-0">
            {filteredTasks.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CheckSquare}
                  title="No matching tasks"
                  description="Adjust your filters or create a new task."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Task</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>Due Date</TableHead>
                    {canEdit && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTasks.map((task) => (
                    <TableRow key={task.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {task.code}
                      </TableCell>
                      <TableCell className="max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {TASK_HIERARCHY_LABELS[task.hierarchyType]}
                          </span>
                          <span className="font-medium text-foreground">{task.title}</span>
                        </div>
                        {task.milestone && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {task.milestone.release.code} · {task.milestone.title}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {task.module ? (
                          <span className="font-mono text-muted-foreground">
                            {task.module.code}
                            {task.submodule ? ` / ${task.submodule.name}` : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        {canEdit ? (
                          <Select
                            value={task.status}
                            onValueChange={(v) => handleStatusChange(task.id, v as TaskStatus)}
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 shadow-none">
                              <TaskStatusBadge status={task.status} />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                                <SelectItem key={k} value={k}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <TaskStatusBadge status={task.status} />
                        )}
                      </TableCell>
                      <TableCell>
                        <PriorityBadge priority={task.priority} />
                      </TableCell>
                      <TableCell className="text-xs">
                        {task.assignee?.name ?? "Unassigned"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatShortDate(task.dueDate)}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              onClick={() => openEditDialog(task)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                              onClick={() => setDeletingTask(task)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Task Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingTask ? `Edit ${editingTask.code}` : "Create Task"}</DialogTitle>
            <DialogDescription>
              Track development work required to build the Engineering Operations Platform.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTask} className="space-y-4">
            {error && (
              <p className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="t-title">Title</Label>
              <Input
                id="t-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="t-desc">Description</Label>
              <Textarea
                id="t-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={hierarchyType}
                  onValueChange={(v) => setHierarchyType(v as TaskHierarchyType)}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_HIERARCHY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as Priority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-due">Due Date</Label>
                <Input
                  id="t-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Module</Label>
                <Select value={moduleId} onValueChange={handleModuleSelect}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.code} — {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Submodule</Label>
                <Select
                  value={submoduleId}
                  onValueChange={setSubmoduleId}
                  disabled={availableSubmodules.length === 0}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {availableSubmodules.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Requirement</Label>
                <Select value={requirementId} onValueChange={setRequirementId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {requirements.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.code} — {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Milestone</Label>
                <Select value={milestoneId} onValueChange={setMilestoneId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {milestones.map((ms) => (
                      <SelectItem key={ms.id} value={ms.id}>
                        {ms.release.code} · {ms.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Assignee</Label>
                <Select value={assigneeId} onValueChange={setAssigneeId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-deps">Dependencies</Label>
                <Input
                  id="t-deps"
                  placeholder="e.g., Depends on TASK-001"
                  value={dependenciesNote}
                  onChange={(e) => setDependenciesNote(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="t-notes">Implementation Notes</Label>
              <Textarea
                id="t-notes"
                rows={2}
                placeholder="Technical notes or edge cases"
                value={implementationNotes}
                onChange={(e) => setImplementationNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingTask ? "Save Task" : "Create Task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingTask)}
        onOpenChange={(open) => {
          if (!open) setDeletingTask(null);
        }}
        title={`Delete ${deletingTask?.code ?? "task"}?`}
        description={`This permanently deletes "${deletingTask?.title ?? ""}".`}
        confirmLabel="Delete Task"
        onConfirm={handleDeleteTask}
        isPending={isPending}
      />
    </div>
  );
}
