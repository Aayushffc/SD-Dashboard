"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Columns3,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  FolderSearch,
  Kanban,
  ListFilter,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  type AzureImportJobState,
  connectAndSyncAzureDevOpsAction,
  deleteAzureConnectionAction,
  discoverAzureProjectsAction,
  getAzureImportJobStatusAction,
  importAllAzureProjectsAction,
} from "@/lib/actions/operations";
import type {
  AzureBriefDoc,
  DiscoveredAzureProject,
} from "@/lib/services/operations";
import { formatRelativeTime } from "@/lib/constants";

export interface AzureConnectionItem {
  id: string;
  organization: string;
  azureProject: string;
  lastSyncedAt: Date | string | null;
  workItemCount: number;
  project: { id: string; code: string; name: string };
}

export interface AzureWorkItemEntry {
  id: string;
  externalId: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo: string | null;
  priority: number | null;
  url: string | null;
  project: { id: string; code: string; name: string };
}

interface AzureWorkspaceProps {
  connections: AzureConnectionItem[];
  workItems: AzureWorkItemEntry[];
  projects: { id: string; code: string; name: string }[];
  briefs?: AzureBriefDoc[];
  hasEnvPat: boolean;
  defaultOrganization?: string;
  canEdit: boolean;
}

function TypeBadge({ type }: { type: string }) {
  const lower = type.toLowerCase();
  const cls = lower.includes("bug")
    ? "border-red-500/30 bg-red-500/10 text-red-700"
    : lower.includes("epic") || lower.includes("feature")
    ? "border-violet-500/30 bg-violet-500/10 text-violet-700"
    : lower.includes("story") || lower.includes("pbi")
    ? "border-sky-500/30 bg-sky-500/10 text-sky-700"
    : "border-border bg-muted/50 text-foreground";

  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {type}
    </span>
  );
}

function StateBadge({ state }: { state: string }) {
  const lower = state.toLowerCase();
  const cls =
    lower === "closed" || lower === "done" || lower === "completed"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
      : lower === "active" || lower === "in progress" || lower === "doing"
      ? "border-amber-500/30 bg-amber-500/10 text-amber-700"
      : lower === "resolved" || lower === "in review"
      ? "border-sky-500/30 bg-sky-500/10 text-sky-700"
      : "border-border bg-muted/50 text-muted-foreground";

  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {state}
    </span>
  );
}

export function AzureWorkspace({
  connections,
  workItems,
  projects,
  briefs = [],
  hasEnvPat,
  defaultOrganization,
  canEdit,
}: AzureWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [projectId, setProjectId] = useState("AUTO");
  const [organization, setOrganization] = useState(defaultOrganization ?? "");
  const [azureProject, setAzureProject] = useState("");
  const [pat, setPat] = useState("");
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [deleting, setDeleting] = useState<AzureConnectionItem | null>(null);
  const [viewingBrief, setViewingBrief] = useState<AzureBriefDoc | null>(null);
  const [importJob, setImportJob] = useState<AzureImportJobState | null>(null);

  const [discoveredProjects, setDiscoveredProjects] = useState<DiscoveredAzureProject[] | null>(
    null
  );
  const [discoverSearch, setDiscoverSearch] = useState("");

  // Filters
  const [itemSearch, setItemSearch] = useState("");
  const [itemProjectFilter, setItemProjectFilter] = useState("ALL");
  const [itemTypeFilter, setItemTypeFilter] = useState("ALL");
  const [itemStateFilter, setItemStateFilter] = useState("ALL");
  const [itemPriorityFilter, setItemPriorityFilter] = useState("ALL");
  const [itemAssigneeFilter, setItemAssigneeFilter] = useState("ALL");

  const filterOptions = useMemo(() => {
    const types = Array.from(new Set(workItems.map((i) => i.workItemType))).sort();
    const states = Array.from(new Set(workItems.map((i) => i.state))).sort();
    const assignees = Array.from(
      new Set(workItems.map((i) => i.assignedTo ?? "Unassigned"))
    ).sort();
    const priorities = Array.from(
      new Set(
        workItems
          .map((i) => i.priority)
          .filter((p): p is number => typeof p === "number")
      )
    ).sort((a, b) => a - b);

    return { types, states, assignees, priorities };
  }, [workItems]);

  const filteredDiscovered = useMemo(() => {
    if (!discoveredProjects) return [];
    const q = discoverSearch.trim().toLowerCase();
    if (!q) return discoveredProjects;
    return discoveredProjects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
    );
  }, [discoveredProjects, discoverSearch]);

  const filteredWorkItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return workItems.filter((item) => {
      if (itemProjectFilter !== "ALL" && item.project.id !== itemProjectFilter) return false;
      if (itemTypeFilter !== "ALL" && item.workItemType !== itemTypeFilter) return false;
      if (itemStateFilter !== "ALL" && item.state !== itemStateFilter) return false;
      if (
        itemPriorityFilter !== "ALL" &&
        String(item.priority ?? "") !== itemPriorityFilter
      ) {
        return false;
      }
      if (
        itemAssigneeFilter !== "ALL" &&
        (item.assignedTo ?? "Unassigned") !== itemAssigneeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.workItemType.toLowerCase().includes(q) ||
        item.state.toLowerCase().includes(q) ||
        String(item.externalId).includes(q) ||
        (item.assignedTo ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    workItems,
    itemSearch,
    itemProjectFilter,
    itemTypeFilter,
    itemStateFilter,
    itemPriorityFilter,
    itemAssigneeFilter,
  ]);

  const hasActiveFilters =
    itemSearch !== "" ||
    itemProjectFilter !== "ALL" ||
    itemTypeFilter !== "ALL" ||
    itemStateFilter !== "ALL" ||
    itemPriorityFilter !== "ALL" ||
    itemAssigneeFilter !== "ALL";

  const stats = useMemo(() => {
    const closedStates = new Set(["closed", "done", "completed", "removed"]);
    const activeStates = new Set(["active", "in progress", "doing", "resolved", "in review"]);
    const completed = workItems.filter((w) => closedStates.has(w.state.toLowerCase())).length;
    const active = workItems.filter((w) => activeStates.has(w.state.toLowerCase())).length;
    return {
      total: workItems.length,
      active,
      completed,
      connectionsCount: connections.length,
    };
  }, [workItems, connections]);

  const boardColumns = useMemo(() => {
    const grouped = new Map<string, AzureWorkItemEntry[]>();
    for (const item of filteredWorkItems) {
      const existing = grouped.get(item.state) ?? [];
      existing.push(item);
      grouped.set(item.state, existing);
    }
    const order = ["New", "To Do", "Active", "In Progress", "Resolved", "Closed", "Done"];
    return Array.from(grouped.entries()).sort(([a], [b]) => {
      const ia = order.findIndex((o) => o.toLowerCase() === a.toLowerCase());
      const ib = order.findIndex((o) => o.toLowerCase() === b.toLowerCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [filteredWorkItems]);

  function clearFilters() {
    setItemSearch("");
    setItemProjectFilter("ALL");
    setItemTypeFilter("ALL");
    setItemStateFilter("ALL");
    setItemPriorityFilter("ALL");
    setItemAssigneeFilter("ALL");
  }

  function handleDiscover() {
    if (!organization.trim()) {
      setMessage({ type: "error", text: "Enter an Azure DevOps organization first." });
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const res = await discoverAzureProjectsAction({
        organization: organization.trim(),
        pat: pat || null,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setDiscoveredProjects(res.projects);
      setMessage({
        type: "success",
        text: `Found ${res.projects.length} project(s) in ${res.organization}.`,
      });
    });
  }

  function handleImportAll(projectNames?: string[]) {
    if (!organization.trim()) return;
    setMessage(null);
    startTransition(async () => {
      const res = await importAllAzureProjectsAction({
        organization: organization.trim(),
        pat: pat || null,
        projectNames,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setImportJob(res.job);
    });
  }

  useEffect(() => {
    if (!importJob || importJob.status !== "RUNNING") return;

    let cancelled = false;
    const timer = setInterval(async () => {
      const res = await getAzureImportJobStatusAction(importJob.jobId);
      if (cancelled) return;
      if (!res.ok) {
        setImportJob((prev) => (prev ? { ...prev, status: "FAILED", error: res.error } : null));
        setMessage({ type: "error", text: res.error });
        return;
      }

      setImportJob(res.job);
      if (res.job.status === "COMPLETED") {
        setMessage({
          type: "success",
          text: `Imported ${res.job.completedProjects} project(s) from ${res.job.organization} (${res.job.totalWorkItemsSynced} work items, repos, pipelines, sprints, and docs briefs).`,
        });
        router.refresh();
      } else if (res.job.status === "FAILED") {
        setMessage({
          type: "error",
          text: res.job.error ?? "Azure DevOps import failed.",
        });
      }
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [importJob, router]);

  function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const isAuto = projectId === "AUTO" || !projectId;
      const res = await connectAndSyncAzureDevOpsAction({
        projectId: isAuto ? null : projectId,
        autoCreateProject: isAuto,
        organization,
        azureProject,
        pat: pat || null,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text:
          res.message ??
          `Synced ${res.syncedCount} work items, ${res.reposCount ?? 0} Azure repos, ${res.pipelinesCount ?? 0} pipelines, and ${res.iterationsCount ?? 0} sprints into Hub Project ${res.projectCode ?? ""}.`,
      });
      router.refresh();
    });
  }

  function handleSyncExisting(conn: AzureConnectionItem) {
    setMessage(null);
    startTransition(async () => {
      const res = await connectAndSyncAzureDevOpsAction({
        projectId: conn.project.id,
        autoCreateProject: false,
        organization: conn.organization,
        azureProject: conn.azureProject,
        pat: pat || null,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text:
          res.message ??
          `Synced ${res.syncedCount} work items, ${res.reposCount ?? 0} repos, ${res.pipelinesCount ?? 0} pipelines.`,
      });
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const res = await deleteAzureConnectionAction(deleting.id);
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
      } else {
        setMessage({
          type: "success",
          text: `Removed ${deleting.organization}/${deleting.azureProject} and cleared its synced work items from ${deleting.project.code}.`,
        });
      }
      setDeleting(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Synced Work Items</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {stats.total}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Across Azure Boards</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Active / In Review</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {stats.active}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Currently in flight</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Completed / Closed</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {stats.completed}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Delivered work items</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Connected Projects</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
              {stats.connectionsCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {briefs.length} project briefs synced
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Organization Discovery & Quick Connect Card */}
      {canEdit && (
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">
                Azure DevOps Organization &amp; Project Sync
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Discover all projects in your organization or sync work items, sprints, repos, and pipelines.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDiscover}
                disabled={isPending || importJob?.status === "RUNNING"}
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
                )}
                Discover Projects
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleImportAll()}
                disabled={isPending || importJob?.status === "RUNNING" || !organization.trim()}
              >
                {importJob?.status === "RUNNING" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                )}
                {importJob?.status === "RUNNING"
                  ? `Importing (${importJob.completedProjects}/${importJob.totalProjects})...`
                  : `Import All from ${organization || "Org"}`}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            <form
              onSubmit={handleConnect}
              autoComplete="off"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
            >
              <div className="space-y-1.5 lg:col-span-3">
                <Label className="text-xs">Hub Project</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTO">Auto-create Hub Project</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 lg:col-span-3">
                <Label htmlFor="az-org" className="text-xs">
                  Organization
                </Label>
                <Input
                  id="az-org"
                  name="azdo_org_name"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder="MechlinTechno"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="h-9 w-full text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="az-proj" className="text-xs">
                  Azure Project
                </Label>
                <Input
                  id="az-proj"
                  name="azdo_project_name"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder="Project name"
                  value={azureProject}
                  onChange={(e) => setAzureProject(e.target.value)}
                  className="h-9 w-full text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="az-pat" className="text-xs">
                  PAT {hasEnvPat ? "(env active)" : "(optional)"}
                </Label>
                <Input
                  id="az-pat"
                  name="azdo_pat_override"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  placeholder={hasEnvPat ? "Using env PAT" : "Personal token"}
                  value={pat}
                  onChange={(e) => setPat(e.target.value)}
                  className="h-9 w-full font-mono text-xs [-webkit-text-security:disc]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 w-full"
                  disabled={isPending || importJob?.status === "RUNNING"}
                >
                  {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Connect &amp; Sync
                </Button>
              </div>
            </form>

            {importJob?.status === "RUNNING" && (
              <div className="mt-3 space-y-2 rounded-md border border-border bg-muted/30 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Import in progress for {importJob.organization}
                    {importJob.currentProject ? ` — syncing ${importJob.currentProject}` : ""}
                  </span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {importJob.completedProjects}/{importJob.totalProjects} projects ·{" "}
                    {importJob.totalWorkItemsSynced} items
                  </span>
                </div>
                <Progress
                  value={
                    importJob.totalProjects > 0
                      ? Math.round((importJob.completedProjects / importJob.totalProjects) * 100)
                      : 0
                  }
                  className="h-1.5"
                />
              </div>
            )}

            {message && (
              <p
                className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                  message.type === "error"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                }`}
              >
                {message.text}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Discovered Organization Projects Picker */}
      <div className="collapsible-grid" data-open={Boolean(discoveredProjects)}>
        <div className="collapsible-inner">
          {discoveredProjects && (
            <Card className="border-border bg-card shadow-2xs">
              <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-sm font-semibold">
                  Projects in {organization} ({filteredDiscovered.length})
                </CardTitle>
                <div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Filter org projects..."
                      value={discoverSearch}
                      onChange={(e) => setDiscoverSearch(e.target.value)}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    onClick={() => setDiscoveredProjects(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="max-h-72 divide-y divide-border/60 overflow-y-auto p-0">
                {filteredDiscovered.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No matching Azure DevOps projects found.
                  </p>
                ) : (
                  filteredDiscovered.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-muted/25"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <a
                            href={proj.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
                          >
                            {proj.name}
                            <ExternalLink className="h-3 w-3 text-muted-foreground" />
                          </a>
                          <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {proj.visibility}
                          </span>
                        </div>
                        {proj.description && (
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {proj.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 shrink-0 px-2.5 text-xs"
                        disabled={isPending}
                        onClick={() => handleImportAll([proj.name])}
                      >
                        Import Project
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Multi-tab Workspace: Work Items, Board View, Projects & Briefs */}
      <Tabs defaultValue="items" className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <TabsList>
            <TabsTrigger value="items">
              <ListFilter className="mr-1.5 h-3.5 w-3.5" />
              Work Items ({filteredWorkItems.length})
            </TabsTrigger>
            <TabsTrigger value="board">
              <Columns3 className="mr-1.5 h-3.5 w-3.5" />
              Board View ({boardColumns.length})
            </TabsTrigger>
            <TabsTrigger value="projects">
              <FolderKanban className="mr-1.5 h-3.5 w-3.5" />
              Projects &amp; Summaries ({connections.length})
            </TabsTrigger>
          </TabsList>

          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 self-start text-xs text-muted-foreground hover:text-foreground"
              onClick={clearFilters}
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>

        {/* Shared Filter Bar (for Work Items & Board views) */}
        {workItems.length > 0 && (
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
              <div className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search ID, title..."
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  className="h-9 w-full pl-9 text-xs"
                />
              </div>

              <Select value={itemProjectFilter} onValueChange={setItemProjectFilter}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Project" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Projects</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={itemTypeFilter} onValueChange={setItemTypeFilter}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  {filterOptions.types.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={itemStateFilter} onValueChange={setItemStateFilter}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="State" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All States</SelectItem>
                  {filterOptions.states.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={itemPriorityFilter} onValueChange={setItemPriorityFilter}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Priorities</SelectItem>
                  {filterOptions.priorities.map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      Priority {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={itemAssigneeFilter} onValueChange={setItemAssigneeFilter}>
                <SelectTrigger className="h-9 w-full text-xs">
                  <SelectValue placeholder="Assignee" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Assignees</SelectItem>
                  {filterOptions.assignees.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
        )}

        {/* Tab 1: Work Items Table */}
        <TabsContent value="items">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-0">
              {filteredWorkItems.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Kanban}
                    title="No matching Azure work items"
                    description={
                      workItems.length === 0
                        ? "Click 'Discover Projects' or 'Import All' above to sync work items from Azure DevOps."
                        : "Adjust or clear your filters above to view synced work items."
                    }
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Assigned To</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredWorkItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          #{item.externalId}
                        </TableCell>
                        <TableCell>
                          <TypeBadge type={item.workItemType} />
                        </TableCell>
                        <TableCell className="max-w-md font-medium">
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 hover:underline"
                            >
                              {item.title}
                              <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                            </a>
                          ) : (
                            item.title
                          )}
                        </TableCell>
                        <TableCell>
                          <StateBadge state={item.state} />
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {item.priority ? `P${item.priority}` : "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {item.project.code}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.assignedTo ?? "Unassigned"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Board View by State */}
        <TabsContent value="board">
          {boardColumns.length === 0 ? (
            <EmptyState
              icon={Columns3}
              title="No work items to display"
              description="Sync an Azure DevOps project or adjust your filters to view the state board."
            />
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {boardColumns.map(([stateName, items]) => (
                <div
                  key={stateName}
                  className="flex w-80 shrink-0 flex-col rounded-xl border border-border bg-muted/25 p-3"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-border/60 pb-2">
                    <StateBadge state={stateName} />
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-0.5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-border bg-card p-3 shadow-2xs transition-colors hover:border-foreground/25"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            #{item.externalId} · {item.project.code}
                          </span>
                          <TypeBadge type={item.workItemType} />
                        </div>
                        <p className="mt-1.5 text-xs font-medium leading-snug text-foreground">
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              {item.title}
                            </a>
                          ) : (
                            item.title
                          )}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="truncate">{item.assignedTo ?? "Unassigned"}</span>
                          {item.priority && <span className="font-mono">P{item.priority}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: Projects, Repos, Pipelines & Sprints Summaries */}
        <TabsContent value="projects" className="space-y-4">
          {connections.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No Azure DevOps projects connected"
              description="Discover and import projects above to view linked boards, repos, pipelines, and sprints."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {connections.map((conn) => {
                const brief = briefs.find((b) => b.projectId === conn.project.id) ?? null;
                return (
                  <Card key={conn.id} className="border-border bg-card shadow-2xs">
                    <CardContent className="space-y-3 p-5 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px]">
                              {conn.project.code}
                            </span>
                            <span className="text-sm font-semibold text-foreground">
                              {conn.organization} / {conn.azureProject}
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">
                            {conn.workItemCount} work items
                            {conn.lastSyncedAt
                              ? ` · synced ${formatRelativeTime(conn.lastSyncedAt)}`
                              : ""}
                          </p>
                        </div>
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => handleSyncExisting(conn)}
                              disabled={isPending}
                            >
                              <RefreshCw className="mr-1 h-3 w-3" />
                              Sync
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                              onClick={() => setDeleting(conn)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {brief && (
                        <div className="flex items-center justify-between border-t border-border/60 pt-3">
                          <span className="text-muted-foreground">
                            Synced Repos, Pipelines &amp; Sprints Brief
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => setViewingBrief(brief)}
                          >
                            <FileText className="mr-1.5 h-3 w-3" />
                            View Summary
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Azure DevOps Project Summary Brief Modal */}
      <Dialog
        open={Boolean(viewingBrief)}
        onOpenChange={(open) => {
          if (!open) setViewingBrief(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewingBrief?.title}</DialogTitle>
            <DialogDescription>
              Synced work-item breakdown, Azure Git repositories, pipelines, and sprints.
            </DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground">
            {viewingBrief?.content}
          </pre>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Remove ${deleting?.organization ?? ""}/${deleting?.azureProject ?? ""} link?`}
        description="Disconnects this Azure DevOps project link and deletes all synced Azure work items assigned to this Hub Project."
        confirmLabel="Remove & Clear Tasks"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
