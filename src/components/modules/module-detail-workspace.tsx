"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  CheckSquare,
  Cpu,
  FileText,
  Layers,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  DecisionStatusBadge,
  ModuleStatusBadge,
  PriorityBadge,
  RequirementStatusBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { ModuleFormDialog } from "@/components/modules/module-form-dialog";
import {
  createSubmoduleAction,
  deleteModuleAction,
  deleteSubmoduleAction,
  updateModuleFunctionalitiesAction,
  updateModuleTechnicalAction,
  updateSubmoduleAction,
} from "@/lib/actions/modules";
import {
  quickCreateDecisionAction,
  quickCreateRequirementAction,
  quickCreateTaskAction,
} from "@/lib/actions/quick-create";
import {
  ACTIVITY_ACTION_LABELS,
  DECISION_STATUS_LABELS,
  MODULE_STATUS_LABELS,
  PRIORITY_LABELS,
  REQUIREMENT_TYPE_LABELS,
  TASK_STATUS_LABELS,
  formatRelativeTime,
  formatShortDate,
} from "@/lib/constants";
import type {
  ActivityAction,
  DecisionStatus,
  ModuleStatus,
  Priority,
  RequirementStatus,
  RequirementType,
  TaskStatus,
} from "@/generated/prisma/enums";

export interface FunctionalityEntry {
  name: string;
  description: string;
  expectedOutcome: string;
  status: string;
}

export interface ModuleDetailData {
  id: string;
  code: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  purpose: string;
  objectives: string | null;
  functionalities: unknown;
  architectureNotes: string | null;
  technicalConsiderations: string | null;
  dependenciesNote: string | null;
  integrationRequirements: string | null;
  implementationNotes: string | null;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
  createdAt: Date | string;
  updatedAt: Date | string;
  ownerId: string | null;
  releaseId: string | null;
  owner: { id: string; name: string; email: string; designation: string | null } | null;
  release: { id: string; code: string; name: string } | null;
  submodules: {
    id: string;
    name: string;
    description: string;
    status: ModuleStatus;
    priority: Priority;
    progress: number;
    _count: { tasks: number; requirements: number };
  }[];
  requirements: {
    id: string;
    code: string;
    title: string;
    type: RequirementType;
    status: RequirementStatus;
    priority: Priority;
    owner: { id: string; name: string } | null;
    _count: { tasks: number };
  }[];
  tasks: {
    id: string;
    code: string;
    title: string;
    status: TaskStatus;
    priority: Priority;
    dueDate: Date | string | null;
    assignee: { id: string; name: string } | null;
    submodule: { id: string; name: string } | null;
  }[];
  decisions: {
    id: string;
    code: string;
    title: string;
    topic: string;
    reasoning: string | null;
    status: DecisionStatus;
    decisionDate: Date | string;
    owner: { id: string; name: string } | null;
  }[];
  activities: {
    id: string;
    action: ActivityAction;
    entityTitle: string;
    summary: string;
    createdAt: Date | string;
    actor: { id: string; name: string } | null;
  }[];
}

interface ModuleDetailWorkspaceProps {
  module: ModuleDetailData;
  users: { id: string; name: string }[];
  releases: { id: string; code: string; name: string }[];
  canEdit: boolean;
  canDelete: boolean;
}

function parseFunctionalities(raw: unknown): FunctionalityEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      name: String(item.name ?? ""),
      description: String(item.description ?? ""),
      expectedOutcome: String(item.expectedOutcome ?? ""),
      status: String(item.status ?? "Planned"),
    }));
}

export function ModuleDetailWorkspace({
  module: mod,
  users,
  releases,
  canEdit,
  canDelete,
}: ModuleDetailWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Dialog states
  const [editModuleOpen, setEditModuleOpen] = useState(false);
  const [deleteModuleOpen, setDeleteModuleOpen] = useState(false);
  const [editTechOpen, setEditTechOpen] = useState(false);
  const [submoduleDialogOpen, setSubmoduleDialogOpen] = useState(false);
  const [editingSubmodule, setEditingSubmodule] = useState<ModuleDetailData["submodules"][0] | null>(
    null
  );
  const [deletingSubmodule, setDeletingSubmodule] = useState<ModuleDetailData["submodules"][0] | null>(
    null
  );
  const [funcDialogOpen, setFuncDialogOpen] = useState(false);
  const [editingFuncIndex, setEditingFuncIndex] = useState<number | null>(null);
  const [addReqOpen, setAddReqOpen] = useState(false);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [addDecOpen, setAddDecOpen] = useState(false);

  const functionalities = parseFunctionalities(mod.functionalities);

  // Submodule form state
  const [subName, setSubName] = useState("");
  const [subDesc, setSubDesc] = useState("");
  const [subStatus, setSubStatus] = useState<ModuleStatus>("PLANNED");
  const [subPriority, setSubPriority] = useState<Priority>("MEDIUM");
  const [subProgress, setSubProgress] = useState("0");

  // Technical details form state
  const [archNotes, setArchNotes] = useState(mod.architectureNotes ?? "");
  const [techConsiderations, setTechConsiderations] = useState(mod.technicalConsiderations ?? "");
  const [depsNote, setDepsNote] = useState(mod.dependenciesNote ?? "");
  const [integrationReqs, setIntegrationReqs] = useState(mod.integrationRequirements ?? "");
  const [implNotes, setImplNotes] = useState(mod.implementationNotes ?? "");

  // Functionality form state
  const [funcName, setFuncName] = useState("");
  const [funcDesc, setFuncDesc] = useState("");
  const [funcOutcome, setFuncOutcome] = useState("");
  const [funcStatus, setFuncStatus] = useState("Planned");

  // Quick Requirement/Task/Decision state
  const [reqTitle, setReqTitle] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [reqType, setReqType] = useState<RequirementType>("FUNCTIONAL");
  const [reqPriority, setReqPriority] = useState<Priority>("MEDIUM");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("PLANNED");
  const [taskPriority, setTaskPriority] = useState<Priority>("MEDIUM");
  const [taskAssigneeId, setTaskAssigneeId] = useState("NONE");

  const [decTitle, setDecTitle] = useState("");
  const [decTopic, setDecTopic] = useState("");
  const [decDesc, setDecDesc] = useState("");
  const [decStatus, setDecStatus] = useState<DecisionStatus>("PROPOSED");

  function openAddSubmodule() {
    setError(null);
    setEditingSubmodule(null);
    setSubName("");
    setSubDesc("");
    setSubStatus("PLANNED");
    setSubPriority("MEDIUM");
    setSubProgress("0");
    setSubmoduleDialogOpen(true);
  }

  function openEditSubmodule(sub: ModuleDetailData["submodules"][0]) {
    setError(null);
    setEditingSubmodule(sub);
    setSubName(sub.name);
    setSubDesc(sub.description);
    setSubStatus(sub.status);
    setSubPriority(sub.priority);
    setSubProgress(String(sub.progress));
    setSubmoduleDialogOpen(true);
  }

  function handleSaveSubmodule(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        name: subName,
        description: subDesc,
        status: subStatus,
        priority: subPriority,
        progress: Number(subProgress) || 0,
      };
      const res = editingSubmodule
        ? await updateSubmoduleAction(editingSubmodule.id, mod.id, payload)
        : await createSubmoduleAction(mod.id, payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSubmoduleDialogOpen(false);
      router.refresh();
    });
  }

  function handleDeleteSubmodule() {
    if (!deletingSubmodule) return;
    startTransition(async () => {
      await deleteSubmoduleAction(deletingSubmodule.id, mod.id);
      setDeletingSubmodule(null);
      router.refresh();
    });
  }

  function handleDeleteModule() {
    startTransition(async () => {
      const res = await deleteModuleAction(mod.id);
      if (res.ok) {
        router.push("/modules");
        router.refresh();
      }
    });
  }

  function handleSaveTechnical(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateModuleTechnicalAction(mod.id, {
        architectureNotes: archNotes,
        technicalConsiderations: techConsiderations,
        dependenciesNote: depsNote,
        integrationRequirements: integrationReqs,
        implementationNotes: implNotes,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setEditTechOpen(false);
      router.refresh();
    });
  }

  function openAddFunc() {
    setError(null);
    setEditingFuncIndex(null);
    setFuncName("");
    setFuncDesc("");
    setFuncOutcome("");
    setFuncStatus("Planned");
    setFuncDialogOpen(true);
  }

  function openEditFunc(index: number, item: FunctionalityEntry) {
    setError(null);
    setEditingFuncIndex(index);
    setFuncName(item.name);
    setFuncDesc(item.description);
    setFuncOutcome(item.expectedOutcome);
    setFuncStatus(item.status);
    setFuncDialogOpen(true);
  }

  function handleSaveFunc(e: React.FormEvent) {
    e.preventDefault();
    const nextList = [...functionalities];
    const entry: FunctionalityEntry = {
      name: funcName,
      description: funcDesc,
      expectedOutcome: funcOutcome,
      status: funcStatus,
    };
    if (editingFuncIndex !== null) {
      nextList[editingFuncIndex] = entry;
    } else {
      nextList.push(entry);
    }
    startTransition(async () => {
      const res = await updateModuleFunctionalitiesAction(mod.id, nextList);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFuncDialogOpen(false);
      router.refresh();
    });
  }

  function handleRemoveFunc(index: number) {
    const nextList = functionalities.filter((_, idx) => idx !== index);
    startTransition(async () => {
      await updateModuleFunctionalitiesAction(mod.id, nextList);
      router.refresh();
    });
  }

  function handleCreateModuleReq(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await quickCreateRequirementAction({
        title: reqTitle,
        description: reqDesc,
        type: reqType,
        priority: reqPriority,
        moduleId: mod.id,
      });
      if (res.ok) {
        setReqTitle("");
        setReqDesc("");
        setAddReqOpen(false);
        router.refresh();
      }
    });
  }

  function handleCreateModuleTask(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await quickCreateTaskAction({
        title: taskTitle,
        description: taskDesc || null,
        status: taskStatus,
        priority: taskPriority,
        moduleId: mod.id,
        assigneeId: taskAssigneeId === "NONE" ? null : taskAssigneeId,
      });
      if (res.ok) {
        setTaskTitle("");
        setTaskDesc("");
        setAddTaskOpen(false);
        router.refresh();
      }
    });
  }

  function handleCreateModuleDecision(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await quickCreateDecisionAction({
        title: decTitle,
        topic: decTopic,
        description: decDesc,
        status: decStatus,
        moduleId: mod.id,
      });
      if (res.ok) {
        setDecTitle("");
        setDecTopic("");
        setDecDesc("");
        setAddDecOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/80 bg-muted/20 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded bg-background px-2 py-0.5 font-mono text-xs font-medium border border-border">
            {mod.code}
          </span>
          <ModuleStatusBadge status={mod.status} />
          <PriorityBadge priority={mod.priority} />
          {mod.release && (
            <span className="text-xs text-muted-foreground">Target: {mod.release.name}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => setEditModuleOpen(true)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Edit Module
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteModuleOpen(true)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* 8-Tab Module Workspace */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="functionality">
            Functionality ({functionalities.length})
          </TabsTrigger>
          <TabsTrigger value="submodules">Submodules ({mod.submodules.length})</TabsTrigger>
          <TabsTrigger value="requirements">Requirements ({mod.requirements.length})</TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({mod.tasks.length})</TabsTrigger>
          <TabsTrigger value="technical">Technical Details</TabsTrigger>
          <TabsTrigger value="decisions">Decisions ({mod.decisions.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity ({mod.activities.length})</TabsTrigger>
        </TabsList>

        {/* 1. Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 border-border/80">
              <CardHeader>
                <CardTitle className="text-base">Module Overview &amp; Objectives</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Purpose
                  </h4>
                  <p className="mt-1 text-foreground">{mod.purpose}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Description
                  </h4>
                  <p className="mt-1 whitespace-pre-line text-muted-foreground">{mod.description}</p>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Objectives
                  </h4>
                  <p className="mt-1 whitespace-pre-line text-muted-foreground">
                    {mod.objectives || "No objectives documented yet."}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader>
                <CardTitle className="text-base">Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium tabular-nums">{mod.progress}%</span>
                  </div>
                  <Progress value={mod.progress} className="h-2" />
                </div>
                <dl className="space-y-2.5 border-t border-border/60 pt-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Owner</dt>
                    <dd className="font-medium">{mod.owner?.name ?? "Unassigned"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Target Release</dt>
                    <dd className="font-medium">{mod.release?.code ?? "Unscheduled"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Created</dt>
                    <dd>{formatShortDate(mod.createdAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Last Updated</dt>
                    <dd>{formatShortDate(mod.updatedAt)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. Functionality */}
        <TabsContent value="functionality">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Planned Functionalities</CardTitle>
                <CardDescription>
                  Core capabilities, expected outcomes, and implementation status.
                </CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={openAddFunc}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Capability
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {functionalities.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No functionalities listed"
                  description="Document the core capabilities planned for this module."
                />
              ) : (
                <div className="space-y-3">
                  {functionalities.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex flex-col justify-between gap-3 rounded-md border border-border/70 p-4 sm:flex-row sm:items-start"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold">{item.name}</h4>
                          <span className="rounded border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium">
                            {item.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">{item.description}</p>
                        {item.expectedOutcome && (
                          <p className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">Expected outcome:</span>{" "}
                            {item.expectedOutcome}
                          </p>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditFunc(idx, item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={() => handleRemoveFunc(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Submodules */}
        <TabsContent value="submodules">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Submodules</CardTitle>
                <CardDescription>
                  Manage functional submodules belonging to {mod.name}.
                </CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={openAddSubmodule}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Submodule
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {mod.submodules.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No submodules defined"
                  description="Break this module down into focused submodules."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Submodule</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Related</TableHead>
                      {canEdit && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mod.submodules.map((sub) => (
                      <TableRow key={sub.id}>
                        <TableCell className="max-w-md">
                          <p className="font-medium">{sub.name}</p>
                          <p className="text-xs text-muted-foreground">{sub.description}</p>
                        </TableCell>
                        <TableCell>
                          <ModuleStatusBadge status={sub.status} />
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={sub.priority} />
                        </TableCell>
                        <TableCell className="w-32">
                          <div className="flex items-center gap-2">
                            <Progress value={sub.progress} className="h-1.5" />
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {sub.progress}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sub._count.requirements} reqs · {sub._count.tasks} tasks
                        </TableCell>
                        {canEdit && (
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => openEditSubmodule(sub)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeletingSubmodule(sub)}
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
        </TabsContent>

        {/* 4. Requirements */}
        <TabsContent value="requirements">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Requirements</CardTitle>
                <CardDescription>Functional and technical requirements scoped to {mod.code}.</CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={() => setAddReqOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Requirement
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {mod.requirements.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No requirements linked"
                  description="Add requirements associated with this module."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Tasks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mod.requirements.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell className="font-mono text-xs">{req.code}</TableCell>
                        <TableCell className="font-medium">{req.title}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {REQUIREMENT_TYPE_LABELS[req.type]}
                        </TableCell>
                        <TableCell>
                          <RequirementStatusBadge status={req.status} />
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={req.priority} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {req._count.tasks}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Tasks */}
        <TabsContent value="tasks">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Tasks</CardTitle>
                <CardDescription>Development tasks associated with {mod.name}.</CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={() => setAddTaskOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Task
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {mod.tasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title="No tasks linked"
                  description="Create development tasks for this module."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Due Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mod.tasks.map((task) => (
                      <TableRow key={task.id}>
                        <TableCell className="font-mono text-xs">{task.code}</TableCell>
                        <TableCell>
                          <p className="font-medium">{task.title}</p>
                          {task.submodule && (
                            <p className="text-xs text-muted-foreground">{task.submodule.name}</p>
                          )}
                        </TableCell>
                        <TableCell>
                          <TaskStatusBadge status={task.status} />
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={task.priority} />
                        </TableCell>
                        <TableCell className="text-xs">{task.assignee?.name ?? "Unassigned"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatShortDate(task.dueDate)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. Technical Details */}
        <TabsContent value="technical">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Technical Details</CardTitle>
                <CardDescription>
                  Architecture notes, technical considerations, dependencies, and integration requirements.
                </CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" variant="outline" onClick={() => setEditTechOpen(true)}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Edit Technical Specs
                </Button>
              )}
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {[
                { label: "Architecture Notes", value: mod.architectureNotes },
                { label: "Technical Considerations", value: mod.technicalConsiderations },
                { label: "Dependencies", value: mod.dependenciesNote },
                { label: "Integration Requirements", value: mod.integrationRequirements },
                { label: "Implementation Notes", value: mod.implementationNotes },
              ].map((block) => (
                <div key={block.label} className="rounded-md border border-border/70 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Cpu className="h-3.5 w-3.5" />
                    {block.label}
                  </h4>
                  <p className="mt-2 whitespace-pre-line text-sm text-foreground">
                    {block.value || "Not documented yet."}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. Decisions */}
        <TabsContent value="decisions">
          <Card className="border-border/80">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Module Decisions</CardTitle>
                <CardDescription>Recorded product and technical decisions for {mod.code}.</CardDescription>
              </div>
              {canEdit && (
                <Button size="sm" onClick={() => setAddDecOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Record Decision
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {mod.decisions.length === 0 ? (
                <EmptyState
                  icon={MessageSquareText}
                  title="No decisions recorded"
                  description="Capture architecture or product decisions affecting this module."
                />
              ) : (
                <div className="space-y-3">
                  {mod.decisions.map((dec) => (
                    <div key={dec.id} className="space-y-1.5 rounded-md border border-border/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-muted-foreground">{dec.code}</span>
                          <span className="text-xs text-muted-foreground">· {dec.topic}</span>
                        </div>
                        <DecisionStatusBadge status={dec.status} />
                      </div>
                      <h4 className="text-sm font-semibold">{dec.title}</h4>
                      {dec.reasoning && (
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Reasoning:</span>{" "}
                          {dec.reasoning}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        Owner: {dec.owner?.name ?? "Unassigned"} · {formatShortDate(dec.decisionDate)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 8. Activity */}
        <TabsContent value="activity">
          <Card className="border-border/80">
            <CardHeader>
              <CardTitle className="text-base">Module Activity History</CardTitle>
              <CardDescription>Audit timeline for {mod.name}.</CardDescription>
            </CardHeader>
            <CardContent>
              {mod.activities.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No module activity yet"
                  description="Updates to this module, its submodules, requirements, or tasks will appear here."
                />
              ) : (
                <ul className="space-y-3">
                  {mod.activities.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-start gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/60" />
                      <div className="space-y-0.5 text-xs">
                        <p className="font-medium text-foreground">
                          {ACTIVITY_ACTION_LABELS[act.action]} · {act.entityTitle}
                        </p>
                        <p className="text-muted-foreground">{act.summary}</p>
                        <p className="text-[11px] text-muted-foreground/80">
                          {act.actor?.name ?? "System"} · {formatRelativeTime(act.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Module Dialog */}
      <ModuleFormDialog
        key={mod.id}
        open={editModuleOpen}
        onOpenChange={setEditModuleOpen}
        initialData={{
          id: mod.id,
          code: mod.code,
          name: mod.name,
          shortDescription: mod.shortDescription,
          description: mod.description,
          purpose: mod.purpose,
          objectives: mod.objectives,
          status: mod.status,
          priority: mod.priority,
          progress: mod.progress,
          ownerId: mod.ownerId,
          releaseId: mod.releaseId,
        }}
        users={users}
        releases={releases}
      />

      {/* Delete Module Confirmation */}
      <ConfirmDialog
        open={deleteModuleOpen}
        onOpenChange={setDeleteModuleOpen}
        title={`Delete ${mod.name}?`}
        description="This permanently deletes this module and all of its submodules. Linked requirements, tasks, and decisions will remain unlinked."
        confirmLabel="Delete Module"
        onConfirm={handleDeleteModule}
        isPending={isPending}
      />

      {/* Submodule Create/Edit Dialog */}
      <Dialog open={submoduleDialogOpen} onOpenChange={setSubmoduleDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingSubmodule ? "Edit Submodule" : "Add Submodule"}</DialogTitle>
            <DialogDescription>Submodule under {mod.name}.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSubmodule} className="space-y-3.5">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="space-y-1.5">
              <Label htmlFor="sub-name">Name</Label>
              <Input
                id="sub-name"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sub-desc">Description</Label>
              <Textarea
                id="sub-desc"
                rows={3}
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={subStatus} onValueChange={(v) => setSubStatus(v as ModuleStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(MODULE_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={subPriority} onValueChange={(v) => setSubPriority(v as Priority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sub-prog">Progress (%)</Label>
                <Input
                  id="sub-prog"
                  type="number"
                  min={0}
                  max={100}
                  value={subProgress}
                  onChange={(e) => setSubProgress(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubmoduleDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingSubmodule ? "Save Submodule" : "Add Submodule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Submodule Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingSubmodule)}
        onOpenChange={(open) => {
          if (!open) setDeletingSubmodule(null);
        }}
        title={`Remove "${deletingSubmodule?.name ?? ""}"?`}
        description="This permanently removes the submodule from this module."
        confirmLabel="Remove Submodule"
        onConfirm={handleDeleteSubmodule}
        isPending={isPending}
      />

      {/* Edit Technical Details Dialog */}
      <Dialog open={editTechOpen} onOpenChange={setEditTechOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Technical Details</DialogTitle>
            <DialogDescription>Architecture, dependencies, and integration requirements for {mod.code}.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTechnical} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="tech-arch">Architecture Notes</Label>
              <Textarea id="tech-arch" rows={2} value={archNotes} onChange={(e) => setArchNotes(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-cons">Technical Considerations</Label>
              <Textarea id="tech-cons" rows={2} value={techConsiderations} onChange={(e) => setTechConsiderations(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-deps">Dependencies</Label>
              <Textarea id="tech-deps" rows={2} value={depsNote} onChange={(e) => setDepsNote(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-int">Integration Requirements</Label>
              <Textarea id="tech-int" rows={2} value={integrationReqs} onChange={(e) => setIntegrationReqs(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tech-impl">Implementation Notes</Label>
              <Textarea id="tech-impl" rows={2} value={implNotes} onChange={(e) => setImplNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTechOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Technical Specs
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Functionality Dialog */}
      <Dialog open={funcDialogOpen} onOpenChange={setFuncDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingFuncIndex !== null ? "Edit Capability" : "Add Capability"}</DialogTitle>
            <DialogDescription>Describe a planned feature and expected outcome.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveFunc} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="func-name">Capability Name</Label>
              <Input id="func-name" value={funcName} onChange={(e) => setFuncName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="func-desc">Description</Label>
              <Textarea id="func-desc" rows={3} value={funcDesc} onChange={(e) => setFuncDesc(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="func-out">Expected Outcome</Label>
              <Input id="func-out" value={funcOutcome} onChange={(e) => setFuncOutcome(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="func-status">Implementation Status</Label>
              <Select value={funcStatus} onValueChange={setFuncStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Proposed">Proposed</SelectItem>
                  <SelectItem value="Planned">Planned</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFuncDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Module-Scoped Quick Requirement Dialog */}
      <Dialog open={addReqOpen} onOpenChange={setAddReqOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Requirement to {mod.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateModuleReq} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={3} value={reqDesc} onChange={(e) => setReqDesc(e.target.value)} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={reqType} onValueChange={(v) => setReqType(v as RequirementType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(REQUIREMENT_TYPE_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={reqPriority} onValueChange={(v) => setReqPriority(v as Priority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddReqOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Create Requirement</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Module-Scoped Quick Task Dialog */}
      <Dialog open={addTaskOpen} onOpenChange={setAddTaskOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Task to {mod.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateModuleTask} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={taskStatus} onValueChange={(v) => setTaskStatus(v as TaskStatus)}>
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
                <Select value={taskPriority} onValueChange={(v) => setTaskPriority(v as Priority)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Assignee</Label>
                <Select value={taskAssigneeId} onValueChange={setTaskAssigneeId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Me</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddTaskOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Create Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Module-Scoped Quick Decision Dialog */}
      <Dialog open={addDecOpen} onOpenChange={setAddDecOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Decision for {mod.code}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateModuleDecision} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={decTitle} onChange={(e) => setDecTitle(e.target.value)} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Topic</Label>
                <Input value={decTopic} onChange={(e) => setDecTopic(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={decStatus} onValueChange={(v) => setDecStatus(v as DecisionStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(DECISION_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={3} value={decDesc} onChange={(e) => setDecDesc(e.target.value)} required />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddDecOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Save Decision</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
