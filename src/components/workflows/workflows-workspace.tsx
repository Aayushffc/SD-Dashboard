"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  GitBranch,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkflowStatusBadge } from "@/components/shared/status-badge";
import {
  createWorkflowAction,
  deleteWorkflowAction,
  updateWorkflowAction,
  updateWorkflowStatusAction,
} from "@/lib/actions/workflows";
import { WORKFLOW_STATUS_LABELS } from "@/lib/constants";
import type { WorkflowStatus } from "@/generated/prisma/enums";

export interface WorkflowStepEntry {
  title: string;
  owner: string;
  note: string;
}

export interface WorkflowListItem {
  id: string;
  title: string;
  description: string;
  steps: unknown;
  responsibleParties: string | null;
  status: WorkflowStatus;
  documentation: string | null;
  moduleId: string | null;
  ownerId: string | null;
  module: { id: string; code: string; name: string } | null;
  owner: { id: string; name: string } | null;
}

interface WorkflowsWorkspaceProps {
  workflows: WorkflowListItem[];
  modules: { id: string; code: string; name: string }[];
  users: { id: string; name: string }[];
  canEdit: boolean;
}

function parseSteps(raw: unknown): WorkflowStepEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .map((s) => ({
      title: String(s.title ?? ""),
      owner: String(s.owner ?? ""),
      note: String(s.note ?? ""),
    }));
}

export function WorkflowsWorkspace({
  workflows,
  modules,
  users,
  canEdit,
}: WorkflowsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WorkflowListItem | null>(null);
  const [deleting, setDeleting] = useState<WorkflowListItem | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [responsibleParties, setResponsibleParties] = useState("");
  const [status, setStatus] = useState<WorkflowStatus>("ACTIVE");
  const [moduleId, setModuleId] = useState("NONE");
  const [ownerId, setOwnerId] = useState("NONE");
  const [documentation, setDocumentation] = useState("");
  const [steps, setSteps] = useState<WorkflowStepEntry[]>([
    { title: "", owner: "", note: "" },
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((w) => {
      if (statusFilter !== "ALL" && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        (w.module?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [workflows, search, statusFilter]);

  function openCreate() {
    setError(null);
    setEditing(null);
    setTitle("");
    setDescription("");
    setResponsibleParties("");
    setStatus("ACTIVE");
    setModuleId("NONE");
    setOwnerId("NONE");
    setDocumentation("");
    setSteps([
      { title: "Trigger / Start", owner: "Developer", note: "" },
      { title: "Review & Verify", owner: "Lead / QA", note: "" },
    ]);
    setDialogOpen(true);
  }

  function openEdit(wf: WorkflowListItem) {
    setError(null);
    setEditing(wf);
    setTitle(wf.title);
    setDescription(wf.description);
    setResponsibleParties(wf.responsibleParties ?? "");
    setStatus(wf.status);
    setModuleId(wf.moduleId ?? "NONE");
    setOwnerId(wf.ownerId ?? "NONE");
    setDocumentation(wf.documentation ?? "");
    const parsed = parseSteps(wf.steps);
    setSteps(parsed.length > 0 ? parsed : [{ title: "", owner: "", note: "" }]);
    setDialogOpen(true);
  }

  function updateStep(index: number, patch: Partial<WorkflowStepEntry>) {
    setSteps((prev) => prev.map((s, idx) => (idx === index ? { ...s, ...patch } : s)));
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanedSteps = steps.filter((s) => s.title.trim().length > 0);
    if (cleanedSteps.length === 0) {
      setError("Add at least one step.");
      return;
    }

    startTransition(async () => {
      const payload = {
        title,
        description,
        responsibleParties: responsibleParties || null,
        status,
        moduleId: moduleId === "NONE" ? null : moduleId,
        ownerId: ownerId === "NONE" ? null : ownerId,
        documentation: documentation || null,
        steps: cleanedSteps,
      };
      const res = editing
        ? await updateWorkflowAction(editing.id, payload)
        : await createWorkflowAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDialogOpen(false);
      router.refresh();
    });
  }

  function handleStatusChange(workflowId: string, nextStatus: WorkflowStatus) {
    startTransition(async () => {
      await updateWorkflowStatusAction(workflowId, nextStatus);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      await deleteWorkflowAction(deleting.id);
      setDeleting(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search workflows..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-background pl-9 text-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[150px] bg-background text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {Object.entries(WORKFLOW_STATUS_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {filtered.length} workflows
          </span>
          {canEdit && (
            <Button size="sm" className="h-9" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Workflow
            </Button>
          )}
        </div>
      </div>

      {/* Visual Workflow Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No workflows found"
          description="Create your first engineering workflow to map clear team steps."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((wf) => {
            const parsedSteps = parseSteps(wf.steps);
            return (
              <Card key={wf.id} className="card-interactive border-border bg-card shadow-2xs">
                <CardHeader className="border-b border-border/60 pb-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base font-semibold">{wf.title}</CardTitle>
                        {wf.module && (
                          <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                            {wf.module.code}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{wf.description}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {canEdit ? (
                        <Select
                          value={wf.status}
                          onValueChange={(v) => handleStatusChange(wf.id, v as WorkflowStatus)}
                          disabled={isPending}
                        >
                          <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 shadow-none">
                            <WorkflowStatusBadge status={wf.status} />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(WORKFLOW_STATUS_LABELS).map(([k, label]) => (
                              <SelectItem key={k} value={k}>
                                {label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <WorkflowStatusBadge status={wf.status} />
                      )}

                      {canEdit && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            onClick={() => openEdit(wf)}
                            aria-label={`Edit ${wf.title}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => setDeleting(wf)}
                            aria-label={`Delete ${wf.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-4">
                  {/* Visual Step Pipeline */}
                  <div className="flex flex-wrap items-stretch gap-2">
                    {parsedSteps.map((step, idx) => (
                      <div key={`${step.title}-${idx}`} className="flex items-center gap-2">
                        <div className="flex min-w-[160px] max-w-[230px] flex-col justify-between rounded-md border border-border/80 bg-muted/30 px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                              STEP {idx + 1}
                            </span>
                            {step.owner && (
                              <span className="truncate rounded bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/60">
                                {step.owner}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-medium text-foreground">{step.title}</p>
                        </div>
                        {idx < parsedSteps.length - 1 && (
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                        )}
                      </div>
                    ))}
                  </div>

                  {(wf.responsibleParties || wf.owner) && (
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                      {wf.responsibleParties && <span>Roles: {wf.responsibleParties}</span>}
                      {wf.owner && <span>Owner: {wf.owner.name}</span>}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Workflow Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Workflow" : "New Workflow"}</DialogTitle>
            <DialogDescription>Define a clear step-by-step team process.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <p className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Workflow Name</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as WorkflowStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(WORKFLOW_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Summary</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="1-line overview of this workflow"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Module</Label>
                <Select value={moduleId} onValueChange={setModuleId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Platform-wide</SelectItem>
                    {modules.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.code} — {m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Select value={ownerId} onValueChange={setOwnerId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Current User</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Responsible Teams</Label>
                <Input
                  value={responsibleParties}
                  onChange={(e) => setResponsibleParties(e.target.value)}
                  placeholder="Eng, QA, PM"
                />
              </div>
            </div>

            {/* Interactive Step Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Steps</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setSteps((prev) => [...prev, { title: "", owner: "", note: "" }])}
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Add Step
                </Button>
              </div>
              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                {steps.map((step, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">
                      {idx + 1}.
                    </span>
                    <Input
                      placeholder="Step action"
                      value={step.title}
                      onChange={(e) => updateStep(idx, { title: e.target.value })}
                      className="h-8 text-xs"
                      required
                    />
                    <Input
                      placeholder="Role"
                      value={step.owner}
                      onChange={(e) => updateStep(idx, { owner: e.target.value })}
                      className="h-8 w-32 text-xs"
                    />
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === 0}
                        onClick={() => moveStep(idx, -1)}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === steps.length - 1}
                        onClick={() => moveStep(idx, 1)}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        disabled={steps.length <= 1}
                        onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Textarea
                rows={2}
                value={documentation}
                onChange={(e) => setDocumentation(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save Workflow" : "Create Workflow"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete "${deleting?.title ?? ""}"?`}
        description="This permanently removes this workflow definition."
        confirmLabel="Delete Workflow"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
