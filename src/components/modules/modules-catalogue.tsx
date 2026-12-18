"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Boxes, Pencil, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleStatusBadge, PriorityBadge } from "@/components/shared/status-badge";
import { ModuleFormDialog, type ModuleFormInitialData } from "@/components/modules/module-form-dialog";
import { updateModuleQuickFieldsAction } from "@/lib/actions/modules";
import { MODULE_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/constants";
import type { ModuleStatus, Priority } from "@/generated/prisma/enums";

export interface ModuleListItem {
  id: string;
  code: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  purpose: string;
  objectives: string | null;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
  ownerId: string | null;
  releaseId: string | null;
  owner: { id: string; name: string; designation: string | null } | null;
  release: { id: string; code: string; name: string } | null;
  _count: {
    submodules: number;
    requirements: number;
    tasks: number;
    decisions: number;
  };
}

interface ModulesCatalogueProps {
  modules: ModuleListItem[];
  users: { id: string; name: string }[];
  releases: { id: string; code: string; name: string }[];
  canEdit: boolean;
}

export function ModulesCatalogue({
  modules,
  users,
  releases,
  canEdit,
}: ModulesCatalogueProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ModuleFormInitialData | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((m) => {
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && m.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.shortDescription.toLowerCase().includes(q) ||
        m.purpose.toLowerCase().includes(q)
      );
    });
  }, [modules, search, statusFilter, priorityFilter]);

  function handleQuickStatusChange(moduleId: string, status: ModuleStatus) {
    startTransition(async () => {
      await updateModuleQuickFieldsAction(moduleId, { status });
      router.refresh();
    });
  }

  function handleQuickPriorityChange(moduleId: string, priority: Priority) {
    startTransition(async () => {
      await updateModuleQuickFieldsAction(moduleId, { priority });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search modules..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-background pl-9 text-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[155px] bg-background text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {Object.entries(MODULE_STATUS_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-9 w-[145px] bg-background text-xs">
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
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            {filtered.length} of {modules.length} modules
          </span>
          {canEdit && (
            <Button size="sm" className="h-9" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Module
            </Button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No matching modules"
          description="Adjust your search or filters, or create a new platform module."
          action={
            canEdit && modules.length === 0 ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Create Module
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map((mod) => (
            <Card key={mod.id} className="card-interactive border-border bg-card shadow-2xs hover:border-foreground/25 hover:shadow-xs">
              <CardContent className="flex h-full flex-col justify-between p-5">
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                        {mod.code}
                      </span>
                      {mod.release && (
                        <span className="rounded border border-border/60 bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {mod.release.code}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canEdit ? (
                        <>
                          <Select
                            value={mod.priority}
                            onValueChange={(v) => handleQuickPriorityChange(mod.id, v as Priority)}
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 text-xs shadow-none">
                              <PriorityBadge priority={mod.priority} />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                                <SelectItem key={k} value={k}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Select
                            value={mod.status}
                            onValueChange={(v) => handleQuickStatusChange(mod.id, v as ModuleStatus)}
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 text-xs shadow-none">
                              <ModuleStatusBadge status={mod.status} />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(MODULE_STATUS_LABELS).map(([k, label]) => (
                                <SelectItem key={k} value={k}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </>
                      ) : (
                        <>
                          <PriorityBadge priority={mod.priority} />
                          <ModuleStatusBadge status={mod.status} />
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <Link
                      href={`/modules/${mod.id}`}
                      className="text-base font-semibold tracking-tight text-foreground hover:underline"
                    >
                      {mod.name}
                    </Link>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {mod.shortDescription}
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-3 border-t border-border/70 pt-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Implementation Progress</span>
                      <span className="font-medium text-foreground tabular-nums">{mod.progress}%</span>
                    </div>
                    <Progress value={mod.progress} className="h-1.5" />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span>{mod._count.submodules} submodules</span>
                      <span className="text-border">·</span>
                      <span>{mod._count.requirements} reqs</span>
                      <span className="text-border">·</span>
                      <span>{mod._count.tasks} tasks</span>
                      {mod.owner && (
                        <>
                          <span className="text-border">·</span>
                          <span>{mod.owner.name}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            setEditingModule({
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
                            })
                          }
                        >
                          <Pencil className="mr-1 h-3 w-3" />
                          Edit
                        </Button>
                      )}
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" asChild>
                        <Link href={`/modules/${mod.id}`}>
                          Open
                          <ArrowRight className="ml-1 h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Dialog */}
      <ModuleFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        users={users}
        releases={releases}
      />

      {/* Edit Dialog */}
      {editingModule && (
        <ModuleFormDialog
          key={editingModule.id}
          open={Boolean(editingModule)}
          onOpenChange={(open) => {
            if (!open) setEditingModule(null);
          }}
          initialData={editingModule}
          users={users}
          releases={releases}
        />
      )}
    </div>
  );
}
