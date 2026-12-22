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
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    releases[0]?.id ?? null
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
    return releases.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.milestones.some((m) => m.title.toLowerCase().includes(q))
    );
  }, [releases, search]);

  const activeRelease = useMemo(() => {
    return (
      filteredReleases.find((r) => r.id === selectedReleaseId) ??
      filteredReleases[0] ??
      null
    );
  }, [filteredReleases, selectedReleaseId]);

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
    <div className="space-y-5 animate-enter">
      {/* Slim Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search releases or milestones..."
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
              Roadmap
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
        /* Clean Linear R1 -> R2 -> R3 -> R4 -> R5 Track + Detail Panel Below */
        <div className="space-y-4">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  Release Progression (R1 → R5)
                </span>
                <span>Hover or click a release to inspect its milestones &amp; modules</span>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="flex min-w-max items-center gap-2">
                  {filteredReleases.map((release, idx) => {
                    const totalMs = release.milestones.length;
                    const doneMs = release.milestones.filter(
                      (m) => m.status === "COMPLETED"
                    ).length;
                    const active = activeRelease?.id === release.id;

                    return (
                      <div key={release.id} className="flex items-center gap-2">
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedReleaseId(release.id)}
                          onFocus={() => setSelectedReleaseId(release.id)}
                          onClick={() => setSelectedReleaseId(release.id)}
                          className={cn(
                            "flex w-48 shrink-0 flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-150",
                            active
                              ? "border-foreground bg-foreground text-background shadow-sm"
                              : "border-border bg-background hover:border-foreground/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "font-mono text-[11px] font-semibold",
                                active ? "text-background/80" : "text-muted-foreground"
                              )}
                            >
                              {release.code}
                            </span>
                            <span className="flex items-center gap-1.5 font-mono text-[11px]">
                              <span
                                className={cn(
                                  "h-2 w-2 rounded-full",
                                  releaseDotClass(release.status)
                                )}
                              />
                              {doneMs}/{totalMs}
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                            {release.name.replace(/^R\d+\s*[–-]\s*/i, "")}
                          </p>
                        </button>

                        {idx < filteredReleases.length - 1 && (
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Clean Release Inspector */}
          {activeRelease && (
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="grid gap-6 p-6 md:grid-cols-12">
                <div className="space-y-3 md:col-span-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs font-medium">
                      {activeRelease.code}
                    </span>
                    <ReleaseStatusBadge status={activeRelease.status} />
                    {activeRelease.targetDate && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatShortDate(activeRelease.targetDate)}
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {activeRelease.name}
                  </h3>

                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {activeRelease.description}
                  </p>

                  {activeRelease.modules.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Linked Modules
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeRelease.modules.map((mod) => (
                          <Link
                            key={mod.id}
                            href={`/modules/${mod.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/35 px-2.5 py-1 text-xs text-foreground hover:bg-muted"
                          >
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {mod.code}
                            </span>
                            <span>{mod.name}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {canEdit && (
                    <div className="flex items-center gap-2 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => openEditRelease(activeRelease)}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Edit Release
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => openCreateMilestone(activeRelease.id)}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Add Milestone
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeletingRelease(activeRelease)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Milestones List for the active release */}
                <div className="space-y-2.5 border-t border-border/60 pt-4 md:col-span-7 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Milestones ({activeRelease.milestones.length})
                  </p>

                  {activeRelease.milestones.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No milestones added to {activeRelease.code} yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border/60 rounded-lg border border-border">
                      {activeRelease.milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground">{ms.title}</p>
                            {ms.description && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                                {ms.description}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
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
                              <>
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
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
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
