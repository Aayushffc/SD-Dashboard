"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Flag,
  GitBranch,
  LayoutList,
  Loader2,
  Map,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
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
import { MilestoneStatusBadge, ReleaseStatusBadge } from "@/components/shared/status-badge";
import {
  createMilestoneAction,
  createReleaseAction,
  deleteMilestoneAction,
  deleteReleaseAction,
  updateMilestoneAction,
  updateMilestoneStatusAction,
  updateReleaseAction,
} from "@/lib/actions/roadmap";
import {
  MILESTONE_STATUS_LABELS,
  RELEASE_STATUS_LABELS,
  formatShortDate,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { MilestoneStatus, ModuleStatus, ReleaseStatus } from "@/generated/prisma/enums";

export interface RoadmapMilestoneItem {
  id: string;
  releaseId: string;
  title: string;
  description: string | null;
  status: MilestoneStatus;
  targetDate: Date | string | null;
  completedAt: Date | string | null;
  _count: { tasks: number };
}

export interface RoadmapReleaseItem {
  id: string;
  code: string;
  name: string;
  description: string;
  status: ReleaseStatus;
  targetDate: Date | string | null;
  modules: {
    id: string;
    code: string;
    name: string;
    status: ModuleStatus;
    progress: number;
  }[];
  milestones: RoadmapMilestoneItem[];
}

export interface RoadmapModuleOption {
  id: string;
  code: string;
  name: string;
  releaseId: string | null;
}

interface RoadmapWorkspaceProps {
  releases: RoadmapReleaseItem[];
  allModules: RoadmapModuleOption[];
  canEdit: boolean;
}

function toDateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function RoadmapWorkspace({
  releases,
  allModules,
  canEdit,
}: RoadmapWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [viewMode, setViewMode] = useState<"timeline" | "list">("timeline");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [error, setError] = useState<string | null>(null);

  // Release dialog state
  const [releaseDialogOpen, setReleaseDialogOpen] = useState(false);
  const [editingRelease, setEditingRelease] = useState<RoadmapReleaseItem | null>(null);
  const [deletingRelease, setDeletingRelease] = useState<RoadmapReleaseItem | null>(null);

  const [relCode, setRelCode] = useState("");
  const [relName, setRelName] = useState("");
  const [relDesc, setRelDesc] = useState("");
  const [relStatus, setRelStatus] = useState<ReleaseStatus>("PLANNED");
  const [relTargetDate, setRelTargetDate] = useState("");
  const [relModuleIds, setRelModuleIds] = useState<string[]>([]);

  // Milestone dialog state
  const [milestoneDialogOpen, setMilestoneDialogOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<RoadmapMilestoneItem | null>(null);
  const [deletingMilestone, setDeletingMilestone] = useState<RoadmapMilestoneItem | null>(null);

  const [msReleaseId, setMsReleaseId] = useState("");
  const [msTitle, setMsTitle] = useState("");
  const [msDesc, setMsDesc] = useState("");
  const [msStatus, setMsStatus] = useState<MilestoneStatus>("NOT_STARTED");
  const [msTargetDate, setMsTargetDate] = useState("");

  // Aggregate summary
  const summary = useMemo(() => {
    const allMilestones = releases.flatMap((r) => r.milestones);
    const completed = allMilestones.filter((m) => m.status === "COMPLETED").length;
    const inProgress = allMilestones.filter((m) => m.status === "IN_PROGRESS").length;
    const activeRelease = releases.find((r) => r.status === "IN_PROGRESS") ?? releases[0] ?? null;
    const overallPct =
      allMilestones.length > 0 ? Math.round((completed / allMilestones.length) * 100) : 0;

    return {
      totalReleases: releases.length,
      totalMilestones: allMilestones.length,
      completedMilestones: completed,
      inProgressMilestones: inProgress,
      activeReleaseName: activeRelease ? activeRelease.code : "—",
      overallPct,
    };
  }, [releases]);

  const filteredReleases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return releases
      .filter((r) => (statusFilter === "ALL" ? true : r.status === statusFilter))
      .map((r) => {
        if (!q) return r;
        const releaseMatches =
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q);
        if (releaseMatches) return r;
        const matchingMilestones = r.milestones.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            (m.description ?? "").toLowerCase().includes(q)
        );
        if (matchingMilestones.length > 0) {
          return { ...r, milestones: matchingMilestones };
        }
        return null;
      })
      .filter((r): r is RoadmapReleaseItem => r !== null);
  }, [releases, search, statusFilter]);

  const flattenedMilestones = useMemo(() => {
    return filteredReleases.flatMap((r) =>
      r.milestones.map((m) => ({
        ...m,
        releaseCode: r.code,
        releaseName: r.name,
      }))
    );
  }, [filteredReleases]);

  function openCreateRelease() {
    setError(null);
    setEditingRelease(null);
    setRelCode(`R${releases.length + 1}`);
    setRelName("");
    setRelDesc("");
    setRelStatus("PLANNED");
    setRelTargetDate("");
    setRelModuleIds([]);
    setReleaseDialogOpen(true);
  }

  function openEditRelease(release: RoadmapReleaseItem) {
    setError(null);
    setEditingRelease(release);
    setRelCode(release.code);
    setRelName(release.name);
    setRelDesc(release.description);
    setRelStatus(release.status);
    setRelTargetDate(toDateInputValue(release.targetDate));
    setRelModuleIds(release.modules.map((m) => m.id));
    setReleaseDialogOpen(true);
  }

  function toggleReleaseModule(moduleId: string) {
    setRelModuleIds((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  }

  function handleSaveRelease(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        code: relCode,
        name: relName,
        description: relDesc,
        status: relStatus,
        targetDate: relTargetDate || null,
        moduleIds: relModuleIds,
      };
      const res = editingRelease
        ? await updateReleaseAction(editingRelease.id, payload)
        : await createReleaseAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReleaseDialogOpen(false);
      router.refresh();
    });
  }

  function handleDeleteRelease() {
    if (!deletingRelease) return;
    startTransition(async () => {
      await deleteReleaseAction(deletingRelease.id);
      setDeletingRelease(null);
      router.refresh();
    });
  }

  function openCreateMilestone(defaultReleaseId?: string) {
    setError(null);
    setEditingMilestone(null);
    setMsReleaseId(defaultReleaseId ?? releases[0]?.id ?? "");
    setMsTitle("");
    setMsDesc("");
    setMsStatus("NOT_STARTED");
    setMsTargetDate("");
    setMilestoneDialogOpen(true);
  }

  function openEditMilestone(ms: RoadmapMilestoneItem) {
    setError(null);
    setEditingMilestone(ms);
    setMsReleaseId(ms.releaseId);
    setMsTitle(ms.title);
    setMsDesc(ms.description ?? "");
    setMsStatus(ms.status);
    setMsTargetDate(toDateInputValue(ms.targetDate));
    setMilestoneDialogOpen(true);
  }

  function handleSaveMilestone(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payload = {
        releaseId: msReleaseId,
        title: msTitle,
        description: msDesc || null,
        status: msStatus,
        targetDate: msTargetDate || null,
      };
      const res = editingMilestone
        ? await updateMilestoneAction(editingMilestone.id, payload)
        : await createMilestoneAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setMilestoneDialogOpen(false);
      router.refresh();
    });
  }

  function handleQuickMilestoneStatus(milestoneId: string, status: MilestoneStatus) {
    startTransition(async () => {
      await updateMilestoneStatusAction(milestoneId, status);
      router.refresh();
    });
  }

  function handleDeleteMilestone() {
    if (!deletingMilestone) return;
    startTransition(async () => {
      await deleteMilestoneAction(deletingMilestone.id);
      setDeletingMilestone(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Planned Releases</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.totalReleases}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Active: <span className="font-mono font-medium text-foreground">{summary.activeReleaseName}</span>
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Milestones</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.totalMilestones}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.inProgressMilestones} currently in progress
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Completed Milestones</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {summary.completedMilestones}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.totalMilestones - summary.completedMilestones} remaining
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Roadmap Completion</span>
              <span className="font-semibold text-foreground tabular-nums">{summary.overallPct}%</span>
            </div>
            <Progress value={summary.overallPct} className="mt-4 h-2" />
            <p className="mt-2 text-xs text-muted-foreground">Across R1–R5 milestones</p>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search releases or milestones..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-background pl-9 text-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[160px] bg-background text-xs">
              <SelectValue placeholder="Release Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Release Statuses</SelectItem>
              {Object.entries(RELEASE_STATUS_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "timeline"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Map className="h-3.5 w-3.5" />
              Roadmap View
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
              List View
            </button>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-9"
              onClick={() => openCreateMilestone()}
              disabled={releases.length === 0}
            >
              <Flag className="mr-1.5 h-3.5 w-3.5" />
              Add Milestone
            </Button>
            <Button size="sm" className="h-9" onClick={openCreateRelease}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Release
            </Button>
          </div>
        )}
      </div>

      {/* View 1: Timeline / Roadmap View */}
      {filteredReleases.length === 0 ? (
        <EmptyState
          icon={Map}
          title="No releases match your filters"
          description="Adjust your search criteria or create a new roadmap release."
        />
      ) : viewMode === "timeline" ? (
        <div className="relative space-y-6 before:absolute before:bottom-6 before:left-5 before:top-6 before:hidden before:w-px before:bg-border md:before:block">
          {filteredReleases.map((release) => {
            const totalMs = release.milestones.length;
            const doneMs = release.milestones.filter((m) => m.status === "COMPLETED").length;
            const releasePct = totalMs > 0 ? Math.round((doneMs / totalMs) * 100) : 0;

            return (
              <div key={release.id} className="relative md:pl-14">
                {/* Timeline node */}
                <div
                  className={cn(
                    "absolute left-2 top-5 hidden h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold md:flex",
                    release.status === "COMPLETED"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
                      : release.status === "IN_PROGRESS"
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-card text-muted-foreground"
                  )}
                >
                  {release.status === "COMPLETED" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    release.code
                  )}
                </div>

                <Card className="card-interactive border-border bg-card shadow-2xs">
                  <CardHeader className="border-b border-border/70 pb-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                            {release.code}
                          </span>
                          <ReleaseStatusBadge status={release.status} />
                          {release.targetDate && (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Calendar className="h-3.5 w-3.5" />
                              Target {formatShortDate(release.targetDate)}
                            </span>
                          )}
                        </div>
                        <CardTitle className="text-base font-semibold tracking-tight">
                          {release.name}
                        </CardTitle>
                        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
                          {release.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {canEdit && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() => openCreateMilestone(release.id)}
                            >
                              <Plus className="mr-1 h-3.5 w-3.5" />
                              Milestone
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              onClick={() => openEditRelease(release)}
                              aria-label={`Edit ${release.code}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              onClick={() => setDeletingRelease(release)}
                              aria-label={`Delete ${release.code}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Progress & Associated Modules */}
                    <div className="mt-4 flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <GitBranch className="h-3.5 w-3.5" />
                          Modules:
                        </span>
                        {release.modules.length === 0 ? (
                          <span className="text-xs text-muted-foreground">None linked</span>
                        ) : (
                          release.modules.map((mod) => (
                            <Link
                              key={mod.id}
                              href={`/modules/${mod.id}`}
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                            >
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {mod.code}
                              </span>
                              <span>{mod.name}</span>
                            </Link>
                          ))
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 sm:w-52">
                        <Progress value={releasePct} className="h-1.5" />
                        <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                          {doneMs}/{totalMs} ({releasePct}%)
                        </span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0">
                    {release.milestones.length === 0 ? (
                      <div className="px-5 py-6 text-center text-xs text-muted-foreground">
                        No milestones defined under {release.code} yet.
                      </div>
                    ) : (
                      <ul className="divide-y divide-border/60">
                        {release.milestones.map((ms) => (
                          <li
                            key={ms.id}
                            className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-foreground">{ms.title}</p>
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                                  {ms._count.tasks} tasks
                                </span>
                              </div>
                              {ms.description && (
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  {ms.description}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                              {ms.targetDate && (
                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                  <Calendar className="h-3.5 w-3.5" />
                                  {formatShortDate(ms.targetDate)}
                                </span>
                              )}

                              {canEdit ? (
                                <Select
                                  value={ms.status}
                                  onValueChange={(v) =>
                                    handleQuickMilestoneStatus(ms.id, v as MilestoneStatus)
                                  }
                                  disabled={isPending}
                                >
                                  <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 shadow-none">
                                    <MilestoneStatusBadge status={ms.status} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Object.entries(MILESTONE_STATUS_LABELS).map(([k, label]) => (
                                      <SelectItem key={k} value={k}>
                                        {label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <MilestoneStatusBadge status={ms.status} />
                              )}

                              {canEdit && (
                                <div className="flex items-center gap-0.5">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0"
                                    onClick={() => openEditMilestone(ms)}
                                    aria-label={`Edit ${ms.title}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                                    onClick={() => setDeletingMilestone(ms)}
                                    aria-label={`Delete ${ms.title}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            );
          })}
        </div>
      ) : (
        /* View 2: Structured List View */
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Release</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Target Date</TableHead>
                  <TableHead>Tasks</TableHead>
                  {canEdit && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {flattenedMilestones.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canEdit ? 6 : 5} className="py-8 text-center text-xs text-muted-foreground">
                      No milestones found.
                    </TableCell>
                  </TableRow>
                ) : (
                  flattenedMilestones.map((ms) => (
                    <TableRow key={ms.id}>
                      <TableCell>
                        <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs font-medium">
                          {ms.releaseCode}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <p className="font-medium text-foreground">{ms.title}</p>
                        {ms.description && (
                          <p className="text-xs text-muted-foreground">{ms.description}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        {canEdit ? (
                          <Select
                            value={ms.status}
                            onValueChange={(v) =>
                              handleQuickMilestoneStatus(ms.id, v as MilestoneStatus)
                            }
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-7 w-auto gap-1 border-none bg-transparent px-1 shadow-none">
                              <MilestoneStatusBadge status={ms.status} />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(MILESTONE_STATUS_LABELS).map(([k, label]) => (
                                <SelectItem key={k} value={k}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <MilestoneStatusBadge status={ms.status} />
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatShortDate(ms.targetDate)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {ms._count.tasks}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              onClick={() => openEditMilestone(ms)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                              onClick={() => setDeletingMilestone(ms)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Release Create / Edit Dialog */}
      <Dialog open={releaseDialogOpen} onOpenChange={setReleaseDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingRelease ? "Edit Release" : "Create Release"}</DialogTitle>
            <DialogDescription>
              Define a release milestone grouping and associate platform modules.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRelease} className="space-y-4">
            {error && (
              <p className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="rel-code">Code</Label>
                <Input
                  id="rel-code"
                  value={relCode}
                  onChange={(e) => setRelCode(e.target.value)}
                  placeholder="R6"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="rel-name">Release Name</Label>
                <Input
                  id="rel-name"
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
                  placeholder="R6 – Cross-Project Governance"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rel-desc">Description</Label>
              <Textarea
                id="rel-desc"
                rows={3}
                value={relDesc}
                onChange={(e) => setRelDesc(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={relStatus} onValueChange={(v) => setRelStatus(v as ReleaseStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(RELEASE_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rel-date">Target Date</Label>
                <Input
                  id="rel-date"
                  type="date"
                  value={relTargetDate}
                  onChange={(e) => setRelTargetDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Associated Modules</Label>
              <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border border-border p-2.5 sm:grid-cols-2">
                {allModules.map((mod) => {
                  const checked = relModuleIds.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleReleaseModule(mod.id)}
                        className="h-3.5 w-3.5 rounded border-border"
                      />
                      <span className="font-mono text-[11px] text-muted-foreground">{mod.code}</span>
                      <span className="truncate">{mod.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReleaseDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingRelease ? "Save Release" : "Create Release"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Milestone Create / Edit Dialog */}
      <Dialog open={milestoneDialogOpen} onOpenChange={setMilestoneDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMilestone ? "Edit Milestone" : "Add Milestone"}</DialogTitle>
            <DialogDescription>
              Track key delivery milestones under a release.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMilestone} className="space-y-4">
            {error && (
              <p className="rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="space-y-1.5">
              <Label>Release</Label>
              <Select value={msReleaseId} onValueChange={setMsReleaseId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {releases.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ms-title">Milestone Title</Label>
              <Input
                id="ms-title"
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ms-desc">Description</Label>
              <Textarea
                id="ms-desc"
                rows={2}
                value={msDesc}
                onChange={(e) => setMsDesc(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={msStatus} onValueChange={(v) => setMsStatus(v as MilestoneStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(MILESTONE_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-date">Target Date</Label>
                <Input
                  id="ms-date"
                  type="date"
                  value={msTargetDate}
                  onChange={(e) => setMsTargetDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMilestoneDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingMilestone ? "Save Milestone" : "Add Milestone"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmations */}
      <ConfirmDialog
        open={Boolean(deletingRelease)}
        onOpenChange={(open) => {
          if (!open) setDeletingRelease(null);
        }}
        title={`Delete ${deletingRelease?.code ?? "release"}?`}
        description="This permanently deletes this release and its milestones. Associated modules will become unscheduled."
        confirmLabel="Delete Release"
        onConfirm={handleDeleteRelease}
        isPending={isPending}
      />

      <ConfirmDialog
        open={Boolean(deletingMilestone)}
        onOpenChange={(open) => {
          if (!open) setDeletingMilestone(null);
        }}
        title={`Delete milestone "${deletingMilestone?.title ?? ""}"?`}
        description="This permanently removes the milestone. Linked tasks will remain in the workspace."
        confirmLabel="Delete Milestone"
        onConfirm={handleDeleteMilestone}
        isPending={isPending}
      />
    </div>
  );
}
