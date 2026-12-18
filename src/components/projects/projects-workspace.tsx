"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ExternalLink,
  FolderKanban,
  GitBranch,
  Kanban,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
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
import {
  createProjectAction,
  deleteProjectAction,
  updateProjectAction,
} from "@/lib/actions/operations";
import { formatRelativeTime } from "@/lib/constants";
import type { ProjectStatus } from "@/generated/prisma/enums";

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ACTIVE: "Active",
  PLANNING: "Planning",
  MAINTENANCE: "Maintenance",
  ARCHIVED: "Archived",
};

export interface ProjectItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  techStack: string | null;
  ownerId: string | null;
  owner: { id: string; name: string } | null;
  repositories: {
    id: string;
    fullName: string;
    url: string;
    defaultBranch: string;
    openPrCount: number;
    readmeSyncedAt: Date | string | null;
    _count: { workflowRuns: number; pullRequests: number };
  }[];
  azureConnection: {
    id: string;
    organization: string;
    azureProject: string;
    workItemCount: number;
    lastSyncedAt: Date | string | null;
  } | null;
  _count: { azureWorkItems: number; documents: number };
}

interface ProjectsWorkspaceProps {
  projects: ProjectItem[];
  users: { id: string; name: string }[];
  canEdit: boolean;
}

export function ProjectsWorkspace({ projects, users, canEdit }: ProjectsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [deleting, setDeleting] = useState<ProjectItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("ACTIVE");
  const [techStack, setTechStack] = useState("");
  const [ownerId, setOwnerId] = useState("NONE");

  function openCreate() {
    setError(null);
    setEditing(null);
    setCode("");
    setName("");
    setDescription("");
    setStatus("ACTIVE");
    setTechStack("");
    setOwnerId("NONE");
    setDialogOpen(true);
  }

  function openEdit(proj: ProjectItem) {
    setError(null);
    setEditing(proj);
    setCode(proj.code);
    setName(proj.name);
    setDescription(proj.description ?? "");
    setStatus(proj.status);
    setTechStack(proj.techStack ?? "");
    setOwnerId(proj.ownerId ?? "NONE");
    setDialogOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        code,
        name,
        description: description || null,
        status,
        techStack: techStack || null,
        ownerId: ownerId === "NONE" ? null : ownerId,
      };
      const res = editing
        ? await updateProjectAction(editing.id, payload)
        : await createProjectAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDialogOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      await deleteProjectAction(deleting.id);
      setDeleting(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground tabular-nums">
          {projects.length} registered {projects.length === 1 ? "project" : "projects"}
        </p>
        {canEdit && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Project
          </Button>
        )}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Add a software project to link its GitHub repositories, READMEs, Actions runs, and Azure DevOps board."
          action={
            canEdit ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" />
                New Project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {projects.map((proj) => (
            <Card key={proj.id} className="card-interactive border-border bg-card shadow-2xs">
              <CardHeader className="border-b border-border/60 pb-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs font-medium">
                        {proj.code}
                      </span>
                      <span className="rounded border border-border/80 bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {PROJECT_STATUS_LABELS[proj.status]}
                      </span>
                    </div>
                    <CardTitle className="text-base font-semibold">{proj.name}</CardTitle>
                    {proj.description && (
                      <p className="text-xs text-muted-foreground">{proj.description}</p>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        onClick={() => openEdit(proj)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeleting(proj)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4 pt-4 text-xs">
                {proj.techStack && (
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Stack:</span> {proj.techStack}
                  </p>
                )}

                {/* Linked GitHub Repositories */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                      GitHub Repositories ({proj.repositories.length})
                    </span>
                    <Link href="/github" className="text-muted-foreground hover:text-foreground hover:underline">
                      Connect / Sync
                    </Link>
                  </div>
                  {proj.repositories.length === 0 ? (
                    <p className="rounded border border-dashed border-border/70 px-3 py-2 text-muted-foreground">
                      No GitHub repository linked.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {proj.repositories.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between rounded border border-border/70 bg-muted/25 px-3 py-1.5"
                        >
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-medium text-foreground hover:underline"
                          >
                            {r.fullName}
                            <ExternalLink className="h-3 w-3 text-muted-foreground" />
                          </a>
                          <span className="text-muted-foreground">
                            {r._count.workflowRuns} runs · {r.openPrCount} open PRs
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Linked Azure DevOps */}
                <div className="flex items-center justify-between rounded border border-border/70 bg-muted/20 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Kanban className="h-3.5 w-3.5 text-muted-foreground" />
                    {proj.azureConnection ? (
                      <span>
                        <strong className="font-medium text-foreground">
                          {proj.azureConnection.organization}/{proj.azureConnection.azureProject}
                        </strong>{" "}
                        · {proj._count.azureWorkItems} items
                        {proj.azureConnection.lastSyncedAt &&
                          ` · synced ${formatRelativeTime(proj.azureConnection.lastSyncedAt)}`}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Azure DevOps not linked</span>
                    )}
                  </div>
                  <Link href="/azure-devops" className="font-medium text-foreground hover:underline">
                    {proj.azureConnection ? "View Items" : "Link"}
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Project" : "New Project"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {error && <p className="text-xs text-destructive">{error}</p>}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ENG-OPS"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Project Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineering Operations Platform"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PROJECT_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Select value={ownerId} onValueChange={setOwnerId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tech Stack</Label>
              <Input
                value={techStack}
                onChange={(e) => setTechStack(e.target.value)}
                placeholder="Next.js, NestJS, PostgreSQL, Prisma"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save Project" : "Create Project"}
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
        title={`Delete ${deleting?.name ?? ""}?`}
        description="This deletes the project and any Azure DevOps items synced under it. Connected GitHub repos will remain."
        confirmLabel="Delete Project"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
