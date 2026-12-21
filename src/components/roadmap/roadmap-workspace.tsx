"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Flag,
  LayoutList,
  Loader2,
  Map as MapIcon,
  Network,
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
import {
  MilestoneStatusBadge,
  ModuleStatusBadge,
  ReleaseStatusBadge,
} from "@/components/shared/status-badge";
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
import type {
  MilestoneStatus,
  ModuleStatus,
  Priority,
  ReleaseStatus,
} from "@/lib/domain-types";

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

export interface RoadmapModuleItem {
  id: string;
  code: string;
  name: string;
  shortDescription?: string;
  purpose?: string;
  status: ModuleStatus;
  priority?: Priority;
  progress: number;
  dependenciesNote?: string | null;
  owner?: { id: string; name: string } | null;
  submodules?: {
    id: string;
    name: string;
    description: string;
    status: ModuleStatus;
    priority: Priority;
    progress: number;
  }[];
  _count?: {
    submodules: number;
    requirements: number;
    tasks: number;
    decisions: number;
  };
}

export interface RoadmapReleaseItem {
  id: string;
  code: string;
  name: string;
  description: string;
  status: ReleaseStatus;
  targetDate: Date | string | null;
  modules: RoadmapModuleItem[];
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

type InspectedTarget =
  | { kind: "release"; release: RoadmapReleaseItem }
  | { kind: "module"; release: RoadmapReleaseItem; module: RoadmapModuleItem }
  | { kind: "milestone"; release: RoadmapReleaseItem; milestone: RoadmapMilestoneItem };

function toDateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function releaseDotClass(status: ReleaseStatus) {
  if (status === "COMPLETED") return "bg-emerald-500";
  if (status === "IN_PROGRESS") return "bg-sky-500";
  if (status === "ON_HOLD") return "bg-amber-500";
  return "bg-muted-foreground/40";
}

function milestoneDotClass(status: MilestoneStatus) {
  if (status === "COMPLETED") return "bg-emerald-500";
  if (status === "IN_PROGRESS") return "bg-sky-500";
  if (status === "DELAYED") return "bg-red-500";
  return "bg-muted-foreground/40";
}

export function RoadmapWorkspace({
  releases,
  allModules,
  canEdit,
}: RoadmapWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [viewMode, setViewMode] = useState<"graph" | "list">("graph");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedTarget | null>(
    releases[0] ? { kind: "release", release: releases[0] } : null
  );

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

  const filteredReleases = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return releases;
    return releases
      .map((r) => {
        const releaseMatches =
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q);
        if (releaseMatches) return r;
        const matchingMilestones = r.milestones.filter((m) =>
          m.title.toLowerCase().includes(q)
        );
        if (matchingMilestones.length > 0) {
          return { ...r, milestones: matchingMilestones };
        }
        return null;
      })
      .filter((r): r is RoadmapReleaseItem => r !== null);
  }, [releases, search]);

  const flattenedMilestones = useMemo(() => {
    return filteredReleases.flatMap((r) =>
      r.milestones.map((m) => ({
        ...m,
        releaseCode: r.code,
        releaseName: r.name,
      }))
    );
  }, [filteredReleases]);

  const activeInspection = useMemo(() => {
    if (inspected) return inspected;
    if (filteredReleases[0]) {
      return { kind: "release" as const, release: filteredReleases[0] };
    }
    return null;
  }, [inspected, filteredReleases]);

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
    <div className="space-y-5 animate-enter">
      {/* Slim Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter releases or milestones..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-card pl-9 text-sm"
            />
          </div>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "graph"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Network className="h-3.5 w-3.5" />
              Graph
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
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-9"
              onClick={() => openCreateMilestone()}
              disabled={releases.length === 0}
            >
              <Flag className="mr-1.5 h-3.5 w-3.5" />
              Milestone
            </Button>
            <Button size="sm" className="h-9" onClick={openCreateRelease}>
              <Plus className="mr-1.5 h-4 w-4" />
              Release
            </Button>
          </div>
        )}
      </div>

      {filteredReleases.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title="No releases found"
          description="Clear the filter or create a roadmap release."
        />
      ) : viewMode === "graph" ? (
        /* Clean Connected Node Graph + Side Detail Inspector */
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="overflow-hidden border-border bg-card shadow-2xs lg:col-span-8">
            <CardContent className="p-0">
              <div className="flex items-center justify-between border-b border-border/60 px-5 py-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Release Progression Graph</span>
                <span>Hover any node for details</span>
              </div>

              <div className="overflow-x-auto bg-muted/15 p-5">
                <div className="flex min-w-max items-start gap-2">
                  {filteredReleases.map((release, idx) => {
                    const totalMs = release.milestones.length;
                    const doneMs = release.milestones.filter(
                      (m) => m.status === "COMPLETED"
                    ).length;
                    const isReleaseActive =
                      activeInspection?.kind === "release" &&
                      activeInspection.release.id === release.id;

                    return (
                      <div key={release.id} className="flex items-start">
                        <div className="flex w-48 flex-col items-center">
                          {/* Primary Release Node */}
                          <button
                            type="button"
                            onMouseEnter={() =>
                              setInspected({ kind: "release", release })
                            }
                            onFocus={() => setInspected({ kind: "release", release })}
                            onClick={() => setInspected({ kind: "release", release })}
                            className={cn(
                              "w-full rounded-xl border bg-card px-3.5 py-3 text-left transition-all duration-150",
                              isReleaseActive
                                ? "border-foreground/60 shadow-sm ring-1 ring-foreground/15"
                                : "border-border hover:border-foreground/35"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-foreground">
                                {release.code}
                              </span>
                              <span className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                                <span
                                  className={cn(
                                    "h-2 w-2 rounded-full",
                                    releaseDotClass(release.status)
                                  )}
                                />
                                {doneMs}/{totalMs}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-foreground">
                              {release.name.replace(/^R\d+\s*[–-]\s*/i, "")}
                            </p>
                          </button>

                          {/* Vertical Connector Stem */}
                          {(release.modules.length > 0 || release.milestones.length > 0) && (
                            <div className="h-5 w-px bg-border" />
                          )}

                          {/* Compact Branch Nodes (Modules & Milestones) */}
                          <div className="relative w-full space-y-1.5 pl-3 before:absolute before:bottom-3 before:left-1 before:top-0 before:w-px before:bg-border">
                            {release.modules.map((mod) => {
                              const active =
                                activeInspection?.kind === "module" &&
                                activeInspection.module.id === mod.id;
                              return (
                                <button
                                  key={mod.id}
                                  type="button"
                                  onMouseEnter={() =>
                                    setInspected({
                                      kind: "module",
                                      release,
                                      module: mod,
                                    })
                                  }
                                  onFocus={() =>
                                    setInspected({
                                      kind: "module",
                                      release,
                                      module: mod,
                                    })
                                  }
                                  onClick={() =>
                                    setInspected({
                                      kind: "module",
                                      release,
                                      module: mod,
                                    })
                                  }
                                  className={cn(
                                    "relative flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors",
                                    active
                                      ? "border-foreground/50 bg-card font-medium text-foreground shadow-2xs"
                                      : "border-border/80 bg-card/80 text-foreground/90 hover:border-foreground/30 hover:bg-card"
                                  )}
                                >
                                  <span className="truncate font-mono">{mod.code}</span>
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    {mod.progress}%
                                  </span>
                                </button>
                              );
                            })}

                            {release.milestones.map((ms) => {
                              const active =
                                activeInspection?.kind === "milestone" &&
                                activeInspection.milestone.id === ms.id;
                              return (
                                <button
                                  key={ms.id}
                                  type="button"
                                  onMouseEnter={() =>
                                    setInspected({
                                      kind: "milestone",
                                      release,
                                      milestone: ms,
                                    })
                                  }
                                  onFocus={() =>
                                    setInspected({
                                      kind: "milestone",
                                      release,
                                      milestone: ms,
                                    })
                                  }
                                  onClick={() =>
                                    setInspected({
                                      kind: "milestone",
                                      release,
                                      milestone: ms,
                                    })
                                  }
                                  className={cn(
                                    "relative flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors",
                                    active
                                      ? "border-foreground/50 bg-card text-foreground shadow-2xs"
                                      : "border-border/60 bg-background/80 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 shrink-0 rounded-full",
                                      milestoneDotClass(ms.status)
                                    )}
                                  />
                                  <span className="truncate">{ms.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Horizontal SVG Arrow Connector between Release Nodes */}
                        {idx < filteredReleases.length - 1 && (
                          <svg
                            width="28"
                            height="64"
                            viewBox="0 0 28 64"
                            className="shrink-0"
                          >
                            <line
                              x1="0"
                              y1="32"
                              x2="22"
                              y2="32"
                              className="stroke-border"
                              strokeWidth="1.5"
                            />
                            <polygon points="20,28 27,32 20,36" className="fill-border" />
                          </svg>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Single Quiet Node Inspector */}
          <Card className="border-border bg-card shadow-2xs lg:col-span-4">
            <CardContent className="flex h-full flex-col justify-between p-5">
              {activeInspection?.kind === "release" && (
                <div className="space-y-4">
                  <div className="space-y-2 border-b border-border/60 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {activeInspection.release.code}
                      </span>
                      <ReleaseStatusBadge status={activeInspection.release.status} />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">
                      {activeInspection.release.name}
                    </h3>
                    {activeInspection.release.targetDate && (
                      <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        Target {formatShortDate(activeInspection.release.targetDate)}
                      </p>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeInspection.release.description}
                  </p>

                  {activeInspection.release.milestones.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Milestones ({activeInspection.release.milestones.length})
                      </p>
                      <ul className="space-y-1 text-xs">
                        {activeInspection.release.milestones.map((ms) => (
                          <li key={ms.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-foreground/90">{ms.title}</span>
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                              {MILESTONE_STATUS_LABELS[ms.status]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {canEdit && (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-3.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => openEditRelease(activeInspection.release)}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => openCreateMilestone(activeInspection.release.id)}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Milestone
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeletingRelease(activeInspection.release)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {activeInspection?.kind === "module" && (
                <div className="space-y-4">
                  <div className="space-y-2 border-b border-border/60 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {activeInspection.module.code} · {activeInspection.release.code}
                      </span>
                      <ModuleStatusBadge status={activeInspection.module.status} />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">
                      {activeInspection.module.name}
                    </h3>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeInspection.module.purpose ??
                      activeInspection.module.shortDescription}
                  </p>

                  {activeInspection.module.submodules &&
                    activeInspection.module.submodules.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                          Submodules ({activeInspection.module.submodules.length})
                        </p>
                        <ul className="space-y-1 text-xs">
                          {activeInspection.module.submodules.slice(0, 5).map((sub) => (
                            <li key={sub.id} className="flex items-center justify-between gap-2">
                              <span className="truncate text-foreground/90">{sub.name}</span>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {sub.progress}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  <div className="border-t border-border/60 pt-3.5">
                    <Button size="sm" variant="outline" className="h-8 w-full text-xs" asChild>
                      <Link href={`/modules/${activeInspection.module.id}`}>
                        Open Module Workspace
                        <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              )}

              {activeInspection?.kind === "milestone" && (
                <div className="space-y-4">
                  <div className="space-y-2 border-b border-border/60 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {activeInspection.release.code} Milestone
                      </span>
                      <MilestoneStatusBadge status={activeInspection.milestone.status} />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">
                      {activeInspection.milestone.title}
                    </h3>
                    {activeInspection.milestone.targetDate && (
                      <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        Target {formatShortDate(activeInspection.milestone.targetDate)}
                      </p>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeInspection.milestone.description || "No milestone notes."}
                  </p>

                  {canEdit && (
                    <div className="flex items-center gap-2 border-t border-border/60 pt-3.5">
                      <Select
                        value={activeInspection.milestone.status}
                        onValueChange={(v) =>
                          handleQuickMilestoneStatus(
                            activeInspection.milestone.id,
                            v as MilestoneStatus
                          )
                        }
                        disabled={isPending}
                      >
                        <SelectTrigger className="h-8 flex-1 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(MILESTONE_STATUS_LABELS).map(([k, label]) => (
                            <SelectItem key={k} value={k}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => openEditMilestone(activeInspection.milestone)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeletingMilestone(activeInspection.milestone)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Clean Compact List View */
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Release</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Target Date</TableHead>
                  {canEdit && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {flattenedMilestones.map((ms) => (
                  <TableRow key={ms.id}>
                    <TableCell className="font-mono text-xs">{ms.releaseCode}</TableCell>
                    <TableCell className="font-medium">{ms.title}</TableCell>
                    <TableCell>
                      <MilestoneStatusBadge status={ms.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatShortDate(ms.targetDate)}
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
                ))}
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
              Define a release stage and link platform modules.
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
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="rel-name">Release Name</Label>
                <Input
                  id="rel-name"
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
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
                <Select
                  value={relStatus}
                  onValueChange={(v) => setRelStatus(v as ReleaseStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(RELEASE_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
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
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {mod.code}
                      </span>
                      <span className="truncate">{mod.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReleaseDialogOpen(false)}
              >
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
            <DialogTitle>
              {editingMilestone ? "Edit Milestone" : "Add Milestone"}
            </DialogTitle>
            <DialogDescription>Track key delivery milestones under a release.</DialogDescription>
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
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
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
                <Select
                  value={msStatus}
                  onValueChange={(v) => setMsStatus(v as MilestoneStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(MILESTONE_STATUS_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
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
              <Button
                type="button"
                variant="outline"
                onClick={() => setMilestoneDialogOpen(false)}
              >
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

      <ConfirmDialog
        open={Boolean(deletingRelease)}
        onOpenChange={(open) => {
          if (!open) setDeletingRelease(null);
        }}
        title={`Delete ${deletingRelease?.code ?? "release"}?`}
        description="Deletes this release and its milestones."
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
        description="Removes this milestone from the roadmap."
        confirmLabel="Delete Milestone"
        onConfirm={handleDeleteMilestone}
        isPending={isPending}
      />
    </div>
  );
}
