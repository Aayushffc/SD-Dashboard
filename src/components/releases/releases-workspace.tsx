"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  ExternalLink,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Trash2,
  Webhook,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { useToast } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import { WorkspaceScopeBar } from "@/components/shared/workspace-scope-bar";
import {
  createReleaseFromPrAction,
  deleteReleaseAction,
  fetchGitHubReleasesAction,
  fetchLatestMergedPrAction,
  fetchRepoRefsAction,
  searchChangelogAction,
  syncGitHubReleasesToDashboardAction,
  updateRepoAutomationAction,
} from "@/lib/actions/releases";
import type {
  GitHubReleaseItem,
  LatestMergedPrResponse,
  ProjectReleaseStatus,
  ReleasesWorkspaceData,
  ReleaseSummaryItem,
  RepositoryRefsResponse,
} from "@/lib/services/releases";

const STATUS_DOT: Record<ProjectReleaseStatus, string> = {
  DRAFT: "bg-muted-foreground/50",
  COLLECTING_CHANGES: "bg-status-info",
  NOTES_GENERATED: "bg-brand",
  UNDER_REVIEW: "bg-status-warning",
  APPROVED: "bg-status-success",
  READY_TO_PUBLISH: "bg-status-warning",
  PUBLISHED: "bg-status-success",
  PARTIALLY_PUBLISHED: "bg-status-warning",
  ARCHIVED: "bg-muted-foreground/40",
};

const STATUS_TEXT: Record<ProjectReleaseStatus, string> = {
  DRAFT: "text-muted-foreground",
  COLLECTING_CHANGES: "text-status-info",
  NOTES_GENERATED: "text-brand-text",
  UNDER_REVIEW: "text-status-warning",
  APPROVED: "text-status-success",
  READY_TO_PUBLISH: "text-status-warning",
  PUBLISHED: "text-status-success",
  PARTIALLY_PUBLISHED: "text-status-warning",
  ARCHIVED: "text-muted-foreground",
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ReleasesWorkspace({
  initialData,
  canEdit,
}: {
  initialData: ReleasesWorkspaceData;
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState("releases");
  const setFeedback = (msg: { type: "success" | "error"; message: string } | null) => {
    if (msg) toast.showToast(msg);
  };

  // Top Project & Repository Scope Bar (always scoped to a Project; All Repositories option inside Project)
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialData.projects[0]?.id ?? "",
  );
  const [selectedRepoId, setSelectedRepoId] = useState(
    (initialData.projects[0]?.repositories?.length ?? 0) > 0 ? "ALL" : "",
  );

  // Releases filters
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Live GitHub branches cache per repoId
  const [repoRefsMap, setRepoRefsMap] = useState<Record<string, RepositoryRefsResponse>>({});

  // PR-based New Release Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [modalProjectId, setModalProjectId] = useState(initialData.projects[0]?.id ?? "");
  const [modalRepoId, setModalRepoId] = useState(
    initialData.projects[0]?.repositories?.[0]?.id ?? "",
  );
  const [modalBranch, setModalBranch] = useState(
    initialData.projects[0]?.repositories?.[0]?.defaultBranch ?? "",
  );
  const [fetchedPrData, setFetchedPrData] = useState<LatestMergedPrResponse | null>(null);
  const [selectedPrNumbers, setSelectedPrNumbers] = useState<number[]>([]);
  const [selectedCommitShas, setSelectedCommitShas] = useState<string[]>([]);
  const [relName, setRelName] = useState("");
  const [relVersion, setRelVersion] = useState("");

  // Auto-release branch & channel configuration per repo
  const [editingRepoId, setEditingRepoId] = useState<string | null>(null);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [selectedAutoDestIds, setSelectedAutoDestIds] = useState<string[]>([]);
  const [autoPublishGh, setAutoPublishGh] = useState(true);

  // Changelog search
  const [changelogSearch, setChangelogSearch] = useState("");
  const [changelogItems, setChangelogItems] = useState<ReleaseSummaryItem[] | null>(null);

  // Live GitHub Releases explorer & pagination (driven by top WorkspaceScopeBar)
  const [ghReleases, setGhReleases] = useState<GitHubReleaseItem[]>([]);
  const [ghReleasesPage, setGhReleasesPage] = useState(1);
  const [ghReleasesHasMore, setGhReleasesHasMore] = useState(false);
  const [ghReleasesLoadedForRepo, setGhReleasesLoadedForRepo] = useState<string | null>(null);
  const [loadingGhReleases, setLoadingGhReleases] = useState(false);
  const [syncingGhReleases, setSyncingGhReleases] = useState(false);
  const [loadingMoreBranchPrs, setLoadingMoreBranchPrs] = useState(false);

  const activeProject = useMemo(
    () => initialData.projects.find((p) => p.id === selectedProjectId) ?? null,
    [initialData.projects, selectedProjectId],
  );

  const scopedRepositories = useMemo(
    () => initialData.repositories.filter((r) => r.projectId === selectedProjectId),
    [initialData.repositories, selectedProjectId],
  );

  const activeGhRepo = useMemo(() => {
    if (selectedRepoId && selectedRepoId !== "ALL") {
      return (
        scopedRepositories.find((r) => r.id === selectedRepoId) ??
        scopedRepositories[0] ??
        null
      );
    }
    return scopedRepositories[0] ?? null;
  }, [scopedRepositories, selectedRepoId]);

  const activeProjectDestinations = useMemo(
    () => initialData.destinations.filter((d) => d.project?.id === selectedProjectId),
    [initialData.destinations, selectedProjectId],
  );

  const activeProjectRules = useMemo(
    () =>
      (initialData.automationRules ?? []).filter(
        (rule) =>
          rule.isActive &&
          (!rule.projectId || rule.projectId === selectedProjectId),
      ),
    [initialData.automationRules, selectedProjectId],
  );

  const scopedReleases = useMemo(() => {
    return initialData.releases.filter((r) => {
      if (r.project.id !== selectedProjectId) return false;
      if (
        selectedRepoId &&
        selectedRepoId !== "ALL" &&
        r.repository &&
        r.repository.id !== selectedRepoId
      ) {
        return false;
      }
      return true;
    });
  }, [initialData.releases, selectedProjectId, selectedRepoId]);

  const scopedMetrics = useMemo(() => {
    const inProgress = scopedReleases.filter(
      (r) => r.status !== "PUBLISHED" && r.status !== "PARTIALLY_PUBLISHED" && r.status !== "ARCHIVED",
    ).length;
    const published = scopedReleases.filter(
      (r) => r.status === "PUBLISHED" || r.status === "PARTIALLY_PUBLISHED",
    ).length;
    return {
      total: scopedReleases.length,
      inProgress,
      published,
    };
  }, [scopedReleases]);

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedReleases.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.version} ${r.project.name} ${r.sourceBranch ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedReleases, statusFilter, searchQuery]);

  const modalProjectRepos = useMemo(
    () => initialData.repositories.filter((r) => r.projectId === modalProjectId),
    [initialData.repositories, modalProjectId],
  );

  async function ensureRepoRefsLoaded(repoId: string) {
    if (!repoId || repoId === "NONE" || repoRefsMap[repoId]) return repoRefsMap[repoId] ?? null;
    const res = await fetchRepoRefsAction(repoId);
    if (res.success && res.data) {
      setRepoRefsMap((prev) => ({ ...prev, [repoId]: res.data! }));
      return res.data;
    }
    return null;
  }

  function handleSelectTopProject(pid: string) {
    setSelectedProjectId(pid);
    setChangelogItems(null);
    setEditingRepoId(null);
    setGhReleases([]);
    setGhReleasesPage(1);
    setGhReleasesHasMore(false);
    setGhReleasesLoadedForRepo(null);

    const projRepos = initialData.repositories.filter((r) => r.projectId === pid);
    setSelectedRepoId(projRepos.length > 0 ? "ALL" : "");
    if (projRepos[0]?.id) {
      void ensureRepoRefsLoaded(projRepos[0].id);
      if (activeTab === "github-releases") {
        void handleFetchGitHubReleases(projRepos[0].id, false);
      }
    }
  }

  function handleSelectTopRepo(rid: string) {
    setSelectedRepoId(rid);
    setEditingRepoId(null);
    setGhReleases([]);
    setGhReleasesPage(1);
    setGhReleasesHasMore(false);
    setGhReleasesLoadedForRepo(null);
    const resolvedRepoId =
      rid && rid !== "ALL" ? rid : scopedRepositories[0]?.id ?? "";
    if (rid && rid !== "ALL") {
      void ensureRepoRefsLoaded(rid);
    }
    if (activeTab === "github-releases" && resolvedRepoId) {
      void handleFetchGitHubReleases(resolvedRepoId, false);
    }
  }

  function handleOpenCreateDialog() {
    const targetProject = activeProject ?? initialData.projects[0] ?? null;
    const projectRepos = targetProject
      ? initialData.repositories.filter((r) => r.projectId === targetProject.id)
      : [];
    const targetRepo =
      selectedRepoId && selectedRepoId !== "ALL"
        ? projectRepos.find((r) => r.id === selectedRepoId) ?? projectRepos[0] ?? null
        : projectRepos[0] ?? null;

    setModalProjectId(targetProject?.id ?? "");
    setModalRepoId(targetRepo?.id ?? "");
    setModalBranch(targetRepo?.defaultBranch ?? "");
    setFetchedPrData(null);
    setSelectedPrNumbers([]);
    setSelectedCommitShas([]);
    setRelName("");
    setRelVersion("");
    setCreateOpen(true);

    if (targetRepo?.id) {
      void ensureRepoRefsLoaded(targetRepo.id);
    }
  }

  function handleFetchBranchHistory(explicitBranch?: string) {
    if (!modalRepoId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await fetchLatestMergedPrAction(
        modalRepoId,
        explicitBranch ?? (modalBranch || undefined),
      );
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to fetch merged PRs." });
        return;
      }
      setFetchedPrData(res.data);
      setModalBranch(res.data.selectedBranch);
      setSelectedPrNumbers(res.data.latestPr ? [res.data.latestPr.number] : []);
      setSelectedCommitShas(
        !res.data.latestPr && res.data.recentCommits.length > 0
          ? [res.data.recentCommits[0].sha]
          : [],
      );
      setRepoRefsMap((prev) => ({
        ...prev,
        [modalRepoId]: {
          repositoryId: res.data!.repositoryId,
          fullName: res.data!.fullName,
          defaultBranch: res.data!.defaultBranch,
          branches: res.data!.branches,
          tags: res.data!.tags,
        },
      }));
    });
  }

  async function handleLoadMoreBranchPrs() {
    if (!modalRepoId || !fetchedPrData) return;
    const nextPage = (fetchedPrData.page ?? 1) + 1;
    setLoadingMoreBranchPrs(true);
    try {
      const res = await fetchLatestMergedPrAction(
        modalRepoId,
        fetchedPrData.selectedBranch,
        undefined,
        nextPage,
      );
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to load more PRs." });
        return;
      }
      const nextData = res.data;
      setFetchedPrData((prev) => {
        if (!prev) return nextData;
        const existingNums = new Set(prev.recentMergedPrs.map((p) => p.number));
        const existingShas = new Set(prev.recentCommits.map((c) => c.sha));
        return {
          ...prev,
          page: nextPage,
          hasMorePrs: nextData.hasMorePrs,
          hasMoreCommits: nextData.hasMoreCommits,
          recentMergedPrs: [
            ...prev.recentMergedPrs,
            ...nextData.recentMergedPrs.filter((p) => !existingNums.has(p.number)),
          ],
          recentCommits: [
            ...prev.recentCommits,
            ...nextData.recentCommits.filter((c) => !existingShas.has(c.sha)),
          ],
        };
      });
    } finally {
      setLoadingMoreBranchPrs(false);
    }
  }

  async function handleFetchGitHubReleases(repoIdOverride?: string, append = false) {
    const targetRepoId = repoIdOverride || activeGhRepo?.id;
    if (!targetRepoId) return;
    const nextPage = append ? ghReleasesPage + 1 : 1;
    setLoadingGhReleases(true);
    try {
      const res = await fetchGitHubReleasesAction(targetRepoId, nextPage);
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to fetch GitHub releases." });
        return;
      }
      setGhReleasesPage(nextPage);
      setGhReleasesHasMore(res.data.hasMore);
      setGhReleasesLoadedForRepo(targetRepoId);
      setGhReleases((prev) => {
        if (!append) return res.data!.releases;
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...res.data!.releases.filter((r) => !seen.has(r.id))];
      });
    } finally {
      setLoadingGhReleases(false);
    }
  }

  async function handleSyncGitHubReleasesToDashboard() {
    if (!activeGhRepo) return;
    setSyncingGhReleases(true);
    try {
      const res = await syncGitHubReleasesToDashboardAction(activeGhRepo.id);
      if (!res.success || !res.data) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to sync GitHub releases to Dashboard.",
        });
        return;
      }
      const { syncedCount, fullName } = res.data;
      setFeedback({
        type: "success",
        message:
          syncedCount > 0
            ? `Synced ${syncedCount} GitHub release(s) from ${fullName} into Dashboard Releases.`
            : `All GitHub releases from ${fullName} are already in Dashboard Releases.`,
      });
      router.refresh();
      await handleFetchGitHubReleases(activeGhRepo.id, false);
    } finally {
      setSyncingGhReleases(false);
    }
  }

  function handleCreateFromPrSelection(generateNotesNow: boolean) {
    if (!modalRepoId || !modalBranch) return;
    if (selectedPrNumbers.length === 0 && selectedCommitShas.length === 0) {
      setFeedback({ type: "error", message: "Select at least one PR or commit to include." });
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const res = await createReleaseFromPrAction({
        repositoryId: modalRepoId,
        branch: modalBranch,
        prNumbers: selectedPrNumbers,
        commitShas: selectedCommitShas,
        generateNotesNow,
        name: relName.trim() || null,
        version: relVersion.trim() || null,
      });
      if (!res.success || !res.data?.id) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to create release.",
        });
        return;
      }
      setCreateOpen(false);
      router.push(`/releases/${res.data.id}`);
    });
  }

  function handleToggleWebhook(
    repo: ReleasesWorkspaceData["repositories"][number],
    nextEnabled: boolean,
    branchesToUse?: string[],
    publishGh?: boolean,
    destinationIds?: string[],
  ) {
    setFeedback(null);
    const actualBranches =
      branchesToUse ??
      (repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
        ? repo.autoReleaseBranches
        : [repo.defaultBranch]);

    const finalDestIds = destinationIds ?? repo.autoReleaseDestinationIds ?? [];

    startTransition(async () => {
      const res = await updateRepoAutomationAction(repo.id, {
        autoReleaseOnPush: nextEnabled,
        autoReleaseBranches: nextEnabled ? actualBranches : [],
        autoPublishToGitHub: publishGh ?? repo.autoPublishToGitHub ?? true,
        autoReleaseNotify: finalDestIds.length > 0,
        autoReleaseDestinationIds: finalDestIds,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to update auto-release." });
        return;
      }
      setEditingRepoId(null);
      setFeedback({
        type: "success",
        message:
          res.data?.webhookNotice ||
          (nextEnabled
            ? `Auto-release enabled for ${repo.fullName}.`
            : `Auto-release paused for ${repo.fullName}.`),
      });
    });
  }

  function handleOpenBranchEditor(repo: ReleasesWorkspaceData["repositories"][number]) {
    setEditingRepoId(repo.id);
    setSelectedBranches(
      repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
        ? repo.autoReleaseBranches
        : [repo.defaultBranch],
    );
    setSelectedAutoDestIds(repo.autoReleaseDestinationIds ?? []);
    setAutoPublishGh(repo.autoPublishToGitHub ?? true);
    void ensureRepoRefsLoaded(repo.id);
  }

  function handleDeleteRelease(id: string) {
    startTransition(async () => {
      const res = await deleteReleaseAction(id);
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to delete release." });
      } else {
        setFeedback({ type: "success", message: "Release deleted." });
      }
    });
  }

  function handleSearchChangelog() {
    startTransition(async () => {
      const res = await searchChangelogAction({
        q: changelogSearch,
        projectId: selectedProjectId,
      });
      if (res.success && res.data) {
        setChangelogItems(res.data);
      }
    });
  }

  const publishedDefaultChangelog = useMemo(
    () =>
      scopedReleases.filter(
        (r) => r.status === "PUBLISHED" || r.status === "PARTIALLY_PUBLISHED",
      ),
    [scopedReleases],
  );

  const visibleChangelog = changelogItems ?? publishedDefaultChangelog;

  if (initialData.projects.length === 0) {
    return (
      <EmptySection
        icon={Rocket}
        title="No projects configured yet"
        description="Create a Project first and connect its GitHub repositories to manage releases and automated release notes."
      />
    );
  }

  return (
    <div className="space-y-6">
      <WorkspaceScopeBar
        projects={initialData.projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectTopProject}
        repositories={scopedRepositories}
        selectedRepoId={selectedRepoId}
        onSelectRepo={handleSelectTopRepo}
        includeAllRepos
        actions={
          canEdit ? (
            <Button size="sm" onClick={handleOpenCreateDialog}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Release
            </Button>
          ) : undefined
        }
      />

      <MetricStrip
        items={[
          { label: "Total Releases", value: scopedMetrics.total },
          { label: "In Progress", value: scopedMetrics.inProgress },
          { label: "Published", value: scopedMetrics.published },
        ]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList>
          <TabsTrigger value="releases">Releases</TabsTrigger>
          <TabsTrigger value="webhooks">Auto-Release</TabsTrigger>
          <TabsTrigger value="github-releases">GitHub Releases</TabsTrigger>
          <TabsTrigger value="changelog">Changelog</TabsTrigger>
        </TabsList>

        {/* TAB 1: Releases */}
        <TabsContent value="releases" className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search release name, version, or branch..."
                className="pl-8"
              />
            </div>
            <div className="w-48">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full min-w-0 bg-card text-xs [&>span]:truncate">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="COLLECTING_CHANGES">Collecting Changes</SelectItem>
                  <SelectItem value="NOTES_GENERATED">Notes Generated</SelectItem>
                  <SelectItem value="PUBLISHED">Published</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredReleases.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No releases yet"
              description="Click New Release above to select merged PRs (single or bundled) and build release notes."
              action={
                canEdit ? (
                  <Button size="sm" onClick={handleOpenCreateDialog}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New Release
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <HairlineList>
              {filteredReleases.map((rel) => (
                <div
                  key={rel.id}
                  className="group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                        {rel.version}
                      </span>
                      <Link
                        href={`/releases/${rel.id}`}
                        className="truncate text-[13.5px] font-semibold text-foreground transition-colors group-hover:text-brand-text"
                      >
                        {rel.name}
                      </Link>
                      <span className="text-[10.5px] font-medium uppercase tracking-wider text-muted-foreground">
                        {rel.environment}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {!activeProject && (
                        <>
                          <span className="font-mono text-foreground/80">{rel.project.code}</span> ·{" "}
                        </>
                      )}
                      <span className="font-mono">{rel.repository?.fullName ?? "Project"}</span> ·{" "}
                      branch <span className="font-mono">{rel.sourceBranch ?? "Default"}</span> ·{" "}
                      {rel._count.changes} changes · {formatDate(rel.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${STATUS_TEXT[rel.status]}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[rel.status]}`} />
                      {rel.status.replace(/_/g, " ")}
                    </span>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/releases/${rel.id}`}>
                        Open
                        <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-destructive"
                        onClick={() => handleDeleteRelease(rel.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>

        {/* TAB 2: Scoped Auto-Release & Connected Delivery Rules */}
        <TabsContent value="webhooks" className="space-y-5">
          {!activeProject ? (
            <EmptySection
              icon={FolderKanban}
              title="Select a project above"
              description="Choose a specific project in the top bar to configure auto-release branches and connected notification channels."
            />
          ) : scopedRepositories.length === 0 ? (
            <EmptySection
              icon={Webhook}
              title={`No repositories in ${activeProject.name}`}
              description="Connect a GitHub repository inside this project first to enable automatic release notes on PR merge."
              action={
                <Button size="sm" asChild>
                  <Link href={`/projects/${activeProject.id}`}>Open Project</Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              <HairlineList>
                {scopedRepositories.map((repo) => {
                  const isEditing = editingRepoId === repo.id;
                  const liveBranches = repoRefsMap[repo.id]?.branches ?? [repo.defaultBranch];
                  const watched =
                    repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
                      ? repo.autoReleaseBranches
                      : [repo.defaultBranch];
                  const configuredDestIds = repo.autoReleaseDestinationIds ?? [];
                  const selectedRepoDests = activeProjectDestinations.filter((d) =>
                    configuredDestIds.includes(d.id),
                  );

                  return (
                    <div key={repo.id} className="space-y-3 px-4 py-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                repo.autoReleaseOnPush ? "bg-status-success" : "bg-muted-foreground/45"
                              }`}
                            />
                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {repo.fullName}
                            </span>
                            <Badge
                              variant="outline"
                              className={
                                repo.autoReleaseOnPush
                                  ? "border-status-success/40 bg-status-success/10 text-[10px] text-status-success"
                                  : "text-[10px] text-muted-foreground"
                              }
                            >
                              {repo.autoReleaseOnPush ? "Active" : "Inactive"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Watched branches:{" "}
                            <span className="font-mono text-foreground">{watched.join(", ")}</span>
                            {" · "}
                            {repo.autoPublishToGitHub ? "Publishes to GitHub" : "Draft only"}
                            {" · "}
                            {selectedRepoDests.length > 0
                              ? `Notifies: ${selectedRepoDests.map((d) => d.name).join(", ")}`
                              : "No direct channels selected"}
                          </p>
                        </div>

                        {canEdit && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                isEditing ? setEditingRepoId(null) : handleOpenBranchEditor(repo)
                              }
                            >
                              {isEditing ? "Close" : "Configure"}
                            </Button>
                            <Button
                              size="sm"
                              variant={repo.autoReleaseOnPush ? "outline" : "default"}
                              disabled={isPending}
                              onClick={() =>
                                handleToggleWebhook(repo, !repo.autoReleaseOnPush)
                              }
                            >
                              {repo.autoReleaseOnPush ? "Pause" : "Enable"}
                            </Button>
                          </div>
                        )}
                      </div>

                      {isEditing && (
                        <div className="space-y-4 rounded-lg border border-border/80 bg-muted/25 p-3.5 text-xs">
                          <div className="space-y-2">
                            <p className="font-medium text-foreground">
                              Watched branches for automatic release notes
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {liveBranches.map((branch) => {
                                const checked = selectedBranches.includes(branch);
                                return (
                                  <button
                                    key={branch}
                                    type="button"
                                    onClick={() =>
                                      setSelectedBranches((prev) =>
                                        prev.includes(branch)
                                          ? prev.filter((b) => b !== branch)
                                          : [...prev, branch],
                                      )
                                    }
                                    className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                                      checked
                                        ? "border-brand/40 bg-brand-subtle font-medium text-brand-text"
                                        : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    {branch}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-2 border-t border-border/60 pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium text-foreground">
                                Push release notes to selected channels
                              </p>
                              {activeProjectDestinations.length > 0 && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedAutoDestIds(
                                        activeProjectDestinations.map((d) => d.id),
                                      )
                                    }
                                    className="cursor-pointer text-[11px] font-medium text-brand-text hover:underline"
                                  >
                                    Select all
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedAutoDestIds([])}
                                    className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                                  >
                                    Clear
                                  </button>
                                </div>
                              )}
                            </div>

                            {activeProjectDestinations.length === 0 ? (
                              <p className="text-muted-foreground">
                                No channels linked to {activeProject.name} yet.{" "}
                                <Link
                                  href={`/projects/${activeProject.id}?tab=channels`}
                                  className="text-brand-text hover:underline"
                                >
                                  Add channels or emails →
                                </Link>
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {activeProjectDestinations.map((dest) => {
                                  const checked = selectedAutoDestIds.includes(dest.id);
                                  return (
                                    <button
                                      key={dest.id}
                                      type="button"
                                      onClick={() =>
                                        setSelectedAutoDestIds((prev) =>
                                          checked
                                            ? prev.filter((id) => id !== dest.id)
                                            : [...prev, dest.id],
                                        )
                                      }
                                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                                        checked
                                          ? "border-status-success/40 bg-status-success/10 font-medium text-status-success"
                                          : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                                      }`}
                                    >
                                      {dest.channelType === "EMAIL" ? (
                                        <Mail className="h-3 w-3" />
                                      ) : (
                                        <MessageSquare className="h-3 w-3" />
                                      )}
                                      <span>{dest.name}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                            <button
                              type="button"
                              onClick={() => setAutoPublishGh((v) => !v)}
                              className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
                                autoPublishGh
                                  ? "border-status-success/40 bg-status-success/10 font-medium text-status-success"
                                  : "border-border bg-background/60 text-muted-foreground"
                              }`}
                            >
                              {autoPublishGh ? "✓ " : ""}Publish to GitHub Releases
                            </button>
                            <Button
                              size="sm"
                              disabled={isPending || selectedBranches.length === 0}
                              onClick={() =>
                                handleToggleWebhook(
                                  repo,
                                  true,
                                  selectedBranches,
                                  autoPublishGh,
                                  selectedAutoDestIds,
                                )
                              }
                            >
                              Save &amp; Enable
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </HairlineList>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2.5 rounded-lg border border-border/70 bg-card p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      Project Channels ({activeProjectDestinations.length})
                    </span>
                    <Link
                      href={`/projects/${activeProject.id}?tab=channels`}
                      className="text-brand-text hover:underline"
                    >
                      Manage Channels &amp; Emails →
                    </Link>
                  </div>
                  {activeProjectDestinations.length === 0 ? (
                    <p className="text-muted-foreground">
                      No Teams or Email destinations linked to {activeProject.name} yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeProjectDestinations.map((dest) => (
                        <Badge
                          key={dest.id}
                          variant="outline"
                          className="gap-1.5 font-normal text-foreground"
                        >
                          {dest.channelType === "EMAIL" ? (
                            <Mail className="h-3 w-3 text-status-info" />
                          ) : (
                            <MessageSquare className="h-3 w-3 text-brand-text" />
                          )}
                          {dest.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 rounded-lg border border-border/70 bg-card p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-foreground">
                      <Zap className="h-3.5 w-3.5 text-brand-text" />
                      <span>Schedule Automation Rules ({activeProjectRules.length})</span>
                    </div>
                    <Link href="/scheduler" className="text-brand-text hover:underline">
                      Open Scheduler Rules →
                    </Link>
                  </div>
                  {activeProjectRules.length === 0 ? (
                    <p className="text-muted-foreground">
                      No active PR Merged or Release Created rules in Scheduling &amp; Delivery.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeProjectRules.map((rule) => (
                        <Badge
                          key={rule.id}
                          variant="outline"
                          className="border-brand/30 bg-brand-subtle text-brand-text"
                        >
                          {rule.name} ({rule.destinations.length} ch)
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Synced & Live GitHub Releases */}
        <TabsContent value="github-releases" className="space-y-4">
          {!activeGhRepo ? (
            <EmptySection
              icon={GitBranch}
              title="No GitHub repositories in this project"
              description="Connect a GitHub repository inside this project to browse and sync its published GitHub releases."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="gap-1.5 font-mono text-xs">
                    <GitBranch className="h-3 w-3 text-muted-foreground" />
                    {activeGhRepo.fullName}
                  </Badge>
                  {selectedRepoId === "ALL" && scopedRepositories.length > 1 && (
                    <span className="text-xs text-muted-foreground">
                      Select a repository in the top bar to switch
                    </span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingGhReleases || syncingGhReleases}
                    onClick={() => void handleFetchGitHubReleases(activeGhRepo.id, false)}
                  >
                    {loadingGhReleases ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {ghReleasesLoadedForRepo === activeGhRepo.id
                      ? "Refresh Releases"
                      : "Fetch Latest Releases"}
                  </Button>
                  {canEdit && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={syncingGhReleases || loadingGhReleases}
                      onClick={() => void handleSyncGitHubReleasesToDashboard()}
                    >
                      {syncingGhReleases ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Rocket className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Sync to Dashboard
                    </Button>
                  )}
                </div>
                {ghReleasesLoadedForRepo === activeGhRepo.id && (
                  <Badge variant="secondary" className="text-xs">
                    {ghReleases.length} release{ghReleases.length === 1 ? "" : "s"} loaded
                  </Badge>
                )}
              </div>

              {ghReleasesLoadedForRepo !== activeGhRepo.id ? (
                <EmptySection
                  icon={Rocket}
                  title={`Load releases for ${activeGhRepo.fullName}`}
                  description="Browse published GitHub releases directly from this repository or sync missing ones into Dashboard Releases."
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={loadingGhReleases || syncingGhReleases}
                        onClick={() => void handleFetchGitHubReleases(activeGhRepo.id, false)}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Fetch GitHub Releases
                      </Button>
                      {canEdit && (
                        <Button
                          size="sm"
                          disabled={syncingGhReleases || loadingGhReleases}
                          onClick={() => void handleSyncGitHubReleasesToDashboard()}
                        >
                          <Rocket className="mr-1.5 h-3.5 w-3.5" />
                          Sync to Dashboard
                        </Button>
                      )}
                    </div>
                  }
                />
              ) : ghReleases.length === 0 ? (
                <EmptySection
                  icon={Rocket}
                  title="No GitHub releases found"
                  description="This repository has no published GitHub releases yet."
                />
              ) : (
                <div className="space-y-3">
                  <HairlineList>
                    {ghReleases.map((rel) => (
                      <div key={rel.id} className="space-y-2 px-4 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                              {rel.tagName}
                            </span>
                            <span className="truncate text-sm font-semibold text-foreground">
                              {rel.name}
                            </span>
                            {rel.prerelease && (
                              <Badge variant="outline" className="text-[10px]">
                                Pre-release
                              </Badge>
                            )}
                            {rel.draft && (
                              <Badge variant="secondary" className="text-[10px]">
                                Draft
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>@{rel.author} · {formatDate(rel.publishedAt)}</span>
                            <a
                              href={rel.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-brand-text hover:underline"
                            >
                              GitHub
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                        {rel.body ? (
                          <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border border-border/60 bg-muted/20 p-3 font-mono text-[11px] leading-relaxed text-foreground/90">
                            {rel.body}
                          </pre>
                        ) : (
                          <p className="text-xs italic text-muted-foreground">
                            No release notes body on GitHub.
                          </p>
                        )}
                      </div>
                    ))}
                  </HairlineList>
                  {ghReleasesHasMore && (
                    <div className="flex justify-center pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingGhReleases}
                        onClick={() => void handleFetchGitHubReleases(undefined, true)}
                      >
                        {loadingGhReleases && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Load more GitHub releases
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* TAB 4: Changelog */}
        <TabsContent value="changelog" className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={changelogSearch}
                onChange={(e) => setChangelogSearch(e.target.value)}
                placeholder="Search versions, features, or fixes..."
                className="pl-8"
              />
            </div>
            <Button size="sm" variant="outline" disabled={isPending} onClick={handleSearchChangelog}>
              Search
            </Button>
          </div>

          {visibleChangelog.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No published releases yet"
              description="Published release notes appear chronologically here."
            />
          ) : (
            <HairlineList>
              {visibleChangelog.map((rel) => (
                <div key={rel.id} className="space-y-1.5 px-4 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/releases/${rel.id}`}
                        className="flex flex-wrap items-center gap-2 text-sm font-semibold hover:underline"
                      >
                        <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                          {rel.project.code} {rel.version}
                        </span>
                        <span>{rel.name}</span>
                      </Link>
                      <Badge variant="outline" className="text-[10px]">
                        {rel.environment}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(rel.publishedAt ?? rel.createdAt)}
                    </span>
                  </div>
                  {rel.notes[0]?.summary && (
                    <p className="text-xs text-muted-foreground">{rel.notes[0].summary}</p>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>
      </Tabs>

      {/* PR-Only New Release Modal (Supports bundling 1 or Multiple PRs) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Release from Merged PRs</DialogTitle>
            <DialogDescription>
              Select one or multiple merged PRs from your repository to include in this release.
            </DialogDescription>
          </DialogHeader>

          {initialData.repositories.length === 0 ? (
            <EmptySection
              icon={GitPullRequest}
              title="No GitHub repositories connected"
              description="Connect a GitHub repository inside a Project first to create releases from merged PRs."
            />
          ) : (
            <div className="min-w-0 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {!activeProject && (
                  <div className="min-w-0 space-y-1.5 sm:col-span-3">
                    <Label className="text-xs text-muted-foreground">Project</Label>
                    <Select
                      value={modalProjectId}
                      onValueChange={(pid) => {
                        setModalProjectId(pid);
                        const first = initialData.repositories.find((r) => r.projectId === pid);
                        setModalRepoId(first?.id ?? "");
                        setModalBranch(first?.defaultBranch ?? "");
                        setFetchedPrData(null);
                        setSelectedPrNumbers([]);
                        setSelectedCommitShas([]);
                        if (first?.id) void ensureRepoRefsLoaded(first.id);
                      }}
                    >
                      <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                        <SelectValue placeholder="Choose project" />
                      </SelectTrigger>
                      <SelectContent>
                        {initialData.projects.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Repository</Label>
                  <Select
                    value={modalRepoId}
                    onValueChange={(rid) => {
                      setModalRepoId(rid);
                      const r = modalProjectRepos.find((x) => x.id === rid);
                      setModalBranch(r?.defaultBranch ?? "");
                      setFetchedPrData(null);
                      setSelectedPrNumbers([]);
                      setSelectedCommitShas([]);
                      void ensureRepoRefsLoaded(rid);
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0 font-mono text-xs [&>span]:truncate">
                      <SelectValue placeholder="Choose repository" />
                    </SelectTrigger>
                    <SelectContent>
                      {modalProjectRepos.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Branch</Label>
                  <Select value={modalBranch} onValueChange={setModalBranch}>
                    <SelectTrigger className="w-full min-w-0 font-mono text-xs [&>span]:truncate">
                      <SelectValue placeholder="Branch" />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        repoRefsMap[modalRepoId]?.branches ??
                        (modalBranch ? [modalBranch] : [])
                      ).map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex min-w-0 items-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={isPending || !modalRepoId}
                    onClick={() => handleFetchBranchHistory()}
                  >
                    {isPending && !fetchedPrData ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Load Merged PRs
                  </Button>
                </div>
              </div>

              {fetchedPrData && (
                <div className="space-y-3">
                  {fetchedPrData.recentMergedPrs.length > 0 ? (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">
                          Recent Merged PRs on{" "}
                          <span className="font-mono text-brand-text">
                            {fetchedPrData.selectedBranch}
                          </span>{" "}
                          ({selectedPrNumbers.length} selected)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPrNumbers(
                                fetchedPrData.recentMergedPrs.map((p) => p.number),
                              )
                            }
                            className="cursor-pointer text-[11px] font-medium text-brand-text hover:underline"
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPrNumbers(
                                fetchedPrData.latestPr ? [fetchedPrData.latestPr.number] : [],
                              )
                            }
                            className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                          >
                            Latest only
                          </button>
                        </div>
                      </div>

                      <div className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-md border border-border/70 bg-card">
                        {fetchedPrData.recentMergedPrs.map((pr) => {
                          const checked = selectedPrNumbers.includes(pr.number);
                          return (
                            <button
                              key={pr.number}
                              type="button"
                              onClick={() =>
                                setSelectedPrNumbers((prev) =>
                                  checked
                                    ? prev.filter((n) => n !== pr.number)
                                    : [...prev, pr.number],
                                )
                              }
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/35"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    checked
                                      ? "border-brand bg-brand text-brand-foreground"
                                      : "border-border bg-background"
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                  #{pr.number}
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {pr.title}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                                @{pr.author}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {fetchedPrData.hasMorePrs && (
                        <div className="flex justify-center pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={loadingMoreBranchPrs}
                            onClick={() => void handleLoadMoreBranchPrs()}
                            className="h-7 text-[11px]"
                          >
                            {loadingMoreBranchPrs && (
                              <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                            )}
                            Load earlier PRs
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                      <p className="text-xs font-medium text-foreground">
                        No merged PRs found targeting {fetchedPrData.selectedBranch}. Pick commits:
                      </p>
                      <div className="max-h-48 divide-y divide-border/60 overflow-y-auto rounded-md border border-border/70 bg-card">
                        {fetchedPrData.recentCommits.map((c) => {
                          const checked = selectedCommitShas.includes(c.sha);
                          return (
                            <button
                              key={c.sha}
                              type="button"
                              onClick={() =>
                                setSelectedCommitShas((prev) =>
                                  checked
                                    ? prev.filter((s) => s !== c.sha)
                                    : [...prev, c.sha],
                                )
                              }
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-muted/35"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    checked
                                      ? "border-brand bg-brand text-brand-foreground"
                                      : "border-border bg-background"
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {c.message}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                                {c.shortSha}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        Release Title (optional)
                      </Label>
                      <Input
                        value={relName}
                        onChange={(e) => setRelName(e.target.value)}
                        placeholder="Auto-named from selected PRs"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        Version Tag (optional)
                      </Label>
                      <Input
                        value={relVersion}
                        onChange={(e) => setRelVersion(e.target.value)}
                        placeholder="Auto-versioned if blank"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              <DialogFooter className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    isPending ||
                    !fetchedPrData ||
                    (selectedPrNumbers.length === 0 && selectedCommitShas.length === 0)
                  }
                  onClick={() => handleCreateFromPrSelection(false)}
                >
                  Create &amp; Curate Changes
                </Button>
                <Button
                  type="button"
                  disabled={
                    isPending ||
                    !fetchedPrData ||
                    (selectedPrNumbers.length === 0 && selectedCommitShas.length === 0)
                  }
                  onClick={() => handleCreateFromPrSelection(true)}
                >
                  {isPending && fetchedPrData ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Create &amp; Generate Notes
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
