"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Boxes,
  CheckSquare,
  FileText,
  Loader2,
  MessageSquareText,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ModuleFormDialog } from "@/components/modules/module-form-dialog";
import {
  quickCreateDecisionAction,
  quickCreateDocumentAction,
  quickCreateRequirementAction,
  quickCreateTaskAction,
} from "@/lib/actions/quick-create";
import {
  DECISION_STATUS_LABELS,
  PRIORITY_LABELS,
  REQUIREMENT_TYPE_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/constants";
import type {
  DecisionStatus,
  DocumentCategory,
  Priority,
  RequirementType,
  TaskStatus,
} from "@/generated/prisma/enums";

const DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  PRODUCT_OVERVIEW: "Product Overview",
  PLATFORM_ARCHITECTURE: "Platform Architecture",
  TECHNOLOGY_STACK: "Technology Stack",
  DATABASE_DESIGN: "Database Design",
  API_DOCUMENTATION: "API Documentation",
  MODULE_SPECIFICATIONS: "Module Specifications",
  INTEGRATION_DOCUMENTATION: "Integration Documentation",
  SECURITY_ARCHITECTURE: "Security Architecture",
  DEVELOPMENT_GUIDELINES: "Development Guidelines",
  DEPLOYMENT_DOCUMENTATION: "Deployment Documentation",
};

interface QuickActionsProps {
  canEdit: boolean;
  modules: { id: string; code: string; name: string }[];
  users: { id: string; name: string }[];
}

export function QuickActions({ canEdit, modules, users }: QuickActionsProps) {
  const router = useRouter();
  const [activeDialog, setActiveDialog] = useState<
    "requirement" | "task" | "module" | "decision" | "document" | null
  >(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Requirement form state
  const [reqTitle, setReqTitle] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [reqType, setReqType] = useState<RequirementType>("FUNCTIONAL");
  const [reqPriority, setReqPriority] = useState<Priority>("MEDIUM");
  const [reqModuleId, setReqModuleId] = useState("NONE");

  // Task form state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("PLANNED");
  const [taskPriority, setTaskPriority] = useState<Priority>("MEDIUM");
  const [taskModuleId, setTaskModuleId] = useState("NONE");
  const [taskAssigneeId, setTaskAssigneeId] = useState("NONE");

  // Decision form state
  const [decTitle, setDecTitle] = useState("");
  const [decTopic, setDecTopic] = useState("");
  const [decDesc, setDecDesc] = useState("");
  const [decSolution, setDecSolution] = useState("");
  const [decStatus, setDecStatus] = useState<DecisionStatus>("PROPOSED");
  const [decModuleId, setDecModuleId] = useState("NONE");

  // Document form state
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState<DocumentCategory>("MODULE_SPECIFICATIONS");
  const [docContent, setDocContent] = useState("");
  const [docModuleId, setDocModuleId] = useState("NONE");

  if (!canEdit) {
    return null;
  }

  function openModal(kind: "requirement" | "task" | "module" | "decision" | "document") {
    setError(null);
    setActiveDialog(kind);
  }

  function handleCreateRequirement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await quickCreateRequirementAction({
        title: reqTitle,
        description: reqDesc,
        type: reqType,
        priority: reqPriority,
        moduleId: reqModuleId === "NONE" ? null : reqModuleId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReqTitle("");
      setReqDesc("");
      setActiveDialog(null);
      router.refresh();
    });
  }

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await quickCreateTaskAction({
        title: taskTitle,
        description: taskDesc || null,
        status: taskStatus,
        priority: taskPriority,
        moduleId: taskModuleId === "NONE" ? null : taskModuleId,
        assigneeId: taskAssigneeId === "NONE" ? null : taskAssigneeId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setTaskTitle("");
      setTaskDesc("");
      setActiveDialog(null);
      router.refresh();
    });
  }

  function handleCreateDecision(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await quickCreateDecisionAction({
        title: decTitle,
        topic: decTopic,
        description: decDesc,
        proposedSolution: decSolution || null,
        status: decStatus,
        moduleId: decModuleId === "NONE" ? null : decModuleId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDecTitle("");
      setDecTopic("");
      setDecDesc("");
      setDecSolution("");
      setActiveDialog(null);
      router.refresh();
    });
  }

  function handleCreateDocument(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await quickCreateDocumentAction({
        title: docTitle,
        category: docCategory,
        content: docContent,
        moduleId: docModuleId === "NONE" ? null : docModuleId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDocTitle("");
      setDocContent("");
      setActiveDialog(null);
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => openModal("requirement")}>
          <FileText className="mr-1.5 h-3.5 w-3.5" />
          Create Requirement
        </Button>
        <Button size="sm" variant="outline" onClick={() => openModal("task")}>
          <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
          Create Task
        </Button>
        <Button size="sm" variant="outline" onClick={() => openModal("decision")}>
          <MessageSquareText className="mr-1.5 h-3.5 w-3.5" />
          Record Decision
        </Button>
        <Button size="sm" variant="outline" onClick={() => openModal("document")}>
          <BookOpen className="mr-1.5 h-3.5 w-3.5" />
          Add Documentation
        </Button>
        <Button size="sm" onClick={() => openModal("module")}>
          <Boxes className="mr-1.5 h-3.5 w-3.5" />
          Add Module
        </Button>
      </div>

      {/* Add Module Dialog */}
      <ModuleFormDialog
        open={activeDialog === "module"}
        onOpenChange={(open) => setActiveDialog(open ? "module" : null)}
        users={users}
      />

      {/* Quick Create Requirement */}
      <Dialog
        open={activeDialog === "requirement"}
        onOpenChange={(open) => setActiveDialog(open ? "requirement" : null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Requirement</DialogTitle>
            <DialogDescription>Capture a new functional or technical requirement.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRequirement} className="space-y-3.5">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="space-y-1.5">
              <Label htmlFor="q-req-title">Title</Label>
              <Input
                id="q-req-title"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-req-desc">Description</Label>
              <Textarea
                id="q-req-desc"
                rows={3}
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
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
              <div className="space-y-1.5">
                <Label>Module</Label>
                <Select value={reqModuleId} onValueChange={setReqModuleId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">General</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.code}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Requirement
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Create Task */}
      <Dialog
        open={activeDialog === "task"}
        onOpenChange={(open) => setActiveDialog(open ? "task" : null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Task</DialogTitle>
            <DialogDescription>Add an engineering task for building the platform.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-3.5">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="space-y-1.5">
              <Label htmlFor="q-task-title">Title</Label>
              <Input
                id="q-task-title"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-task-desc">Description</Label>
              <Textarea
                id="q-task-desc"
                rows={2}
                value={taskDesc}
                onChange={(e) => setTaskDesc(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
                <Label>Module</Label>
                <Select value={taskModuleId} onValueChange={setTaskModuleId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.code} — {m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Assignee</Label>
                <Select value={taskAssigneeId} onValueChange={setTaskAssigneeId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Current User</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Task
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Record Decision */}
      <Dialog
        open={activeDialog === "decision"}
        onOpenChange={(open) => setActiveDialog(open ? "decision" : null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Decision</DialogTitle>
            <DialogDescription>Log a technical or product decision so context is preserved.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDecision} className="space-y-3.5">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="q-dec-title">Title</Label>
                <Input
                  id="q-dec-title"
                  value={decTitle}
                  onChange={(e) => setDecTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-dec-topic">Topic</Label>
                <Input
                  id="q-dec-topic"
                  value={decTopic}
                  onChange={(e) => setDecTopic(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-dec-desc">Context &amp; Description</Label>
              <Textarea
                id="q-dec-desc"
                rows={2}
                value={decDesc}
                onChange={(e) => setDecDesc(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-dec-sol">Proposed Solution</Label>
              <Textarea
                id="q-dec-sol"
                rows={2}
                value={decSolution}
                onChange={(e) => setDecSolution(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
              <div className="space-y-1.5">
                <Label>Module</Label>
                <Select value={decModuleId} onValueChange={setDecModuleId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Platform-wide</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.code} — {m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Decision
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Add Documentation */}
      <Dialog
        open={activeDialog === "document"}
        onOpenChange={(open) => setActiveDialog(open ? "document" : null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Documentation</DialogTitle>
            <DialogDescription>Create a Markdown document stored in PostgreSQL.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDocument} className="space-y-3.5">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="space-y-1.5">
              <Label htmlFor="q-doc-title">Document Title</Label>
              <Input
                id="q-doc-title"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={docCategory} onValueChange={(v) => setDocCategory(v as DocumentCategory)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(DOC_CATEGORY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Related Module</Label>
                <Select value={docModuleId} onValueChange={setDocModuleId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">General</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.code} — {m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-doc-content">Markdown Content</Label>
              <Textarea
                id="q-doc-content"
                rows={5}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Publish Document
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
