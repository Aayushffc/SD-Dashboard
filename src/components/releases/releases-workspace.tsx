"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Trash2,
  Webhook,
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
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  createReleaseAction,
  createReleaseFromPrAction,
  deleteReleaseAction,
  fetchLatestMergedPrAction,
  fetchRepoRefsAction,
  searchChangelogAction,
  updateRepoAutomationAction,
} from "@/lib/actions/releases";
import type {
  LatestMergedPrResponse,
  ProjectReleaseEnvironment,
  ProjectReleaseStatus,
  ProjectReleaseType,
  ReleasesWorkspaceData,
  ReleaseSummaryItem,
  RepositoryRefsResponse,
} from "@/lib/services/releases";

const STATUS_BADGE: Record<ProjectReleaseStatus, string> = {
  DRAFT: "bg-muted text-muted-foreground border-border",
  COLLECTING_CHANGES: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30",
  NOTES_GENERATED: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30",
  UNDER_REVIEW: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30",
  APPROVED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  READY_TO_PUBLISH: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
  PUBLISHED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  PARTIALLY_PUBLISHED: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
  ARCHIVED: "bg-muted text-muted-foreground border-border",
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
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState("releases");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  // Filters
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Create Manual Release Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [relProjectId, setRelProjectId] = useState(initialData.projects[0]?.id ?? "");
  const [relRepoId, setRelRepoId] = useState(
    initialData.projects[0]?.repositories?.[0]?.id ?? "NONE",
  );
  const [relBranch, setRelBranch] = useState(
    initialData.projects[0]?.repositories?.[0]?.defaultBranch ?? "",
  );
  const [relName, setRelName] = useState("");
  const [relVersion, setRelVersion] = useState("1.0.0");
  const [relType, setRelType] = useState<ProjectReleaseType>("MINOR");
  const [relEnv, setRelEnv] = useState<ProjectReleaseEnvironment>("PRODUCTION");

  // Live GitHub branches cache per repoId
  const [repoRefsMap, setRepoRefsMap] = useState<Record<string, RepositoryRefsResponse>>({});

  // Fetch Latest Merged PR tab state
  const [prRepoId, setPrRepoId] = useState(initialData.repositories[0]?.id ?? "");
  const [prBranch, setPrBranch] = useState(initialData.repositories[0]?.defaultBranch ?? "");
  const [prNumberFilter, setPrNumberFilter] = useState<number | null>(null);
  const [fetchedPrData, setFetchedPrData] = useState<LatestMergedPrResponse | null>(null);

  // Webhook Automation editing per repo
  const [editingRepoId, setEditingRepoId] = useState<string | null>(null);
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);

  // Changelog search state
  const [changelogSearch, setChangelogSearch] = useState("");
  const [changelogProject, setChangelogProject] = useState("ALL");
  const [changelogItems, setChangelogItems] = useState<ReleaseSummaryItem[] | null>(null);

  const selectedProjectRepos = useMemo(() => {
    return initialData.repositories.filter((r) => r.projectId === relProjectId);
  }, [initialData.repositories, relProjectId]);

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialData.releases.filter((r) => {
      if (projectFilter !== "ALL" && r.project.id !== projectFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.version} ${r.project.name} ${r.sourceBranch ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialData.releases, projectFilter, statusFilter, searchQuery]);

  async function ensureRepoRefsLoaded(repoId: string) {
    if (!repoId || repoId === "NONE" || repoRefsMap[repoId]) return repoRefsMap[repoId] ?? null;
    const res = await fetchRepoRefsAction(repoId);
    if (res.success && res.data) {
      setRepoRefsMap((prev) => ({ ...prev, [repoId]: res.data! }));
      return res.data;
    }
    return null;
  }

  function handleOpenCreateDialog() {
    const firstProj = initialData.projects[0];
    const firstRepo = firstProj?.repositories?.[0];
    setRelProjectId(firstProj?.id ?? "");
    setRelRepoId(firstRepo?.id ?? "NONE");
    setRelBranch(firstRepo?.defaultBranch ?? "");
    setCreateOpen(true);
    if (firstRepo?.id) {
      void ensureRepoRefsLoaded(firstRepo.id);
    }
  }

  function handleCreateRelease(e: React.FormEvent) {
    e.preventDefault();
    if (!relProjectId || !relName.trim() || !relVersion.trim()) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await createReleaseAction({
        projectId: relProjectId,
        repositoryId: relRepoId === "NONE" ? null : relRepoId,
        sourceBranch: relBranch.trim() || null,
        name: relName.trim(),
        version: relVersion.trim(),
        releaseType: relType,
        environment: relEnv,
        autoCollect: true,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to create release." });
        return;
      }
      setCreateOpen(false);
      setRelName("");
      if (res.data?.id) {
        router.push(`/releases/${res.data.id}`);
      } else {
        router.refresh();
      }
    });
  }

  function handleFetchLatestPr(explicitBranch?: string, explicitPrNum?: number | null) {
    if (!prRepoId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await fetchLatestMergedPrAction(
        prRepoId,
        explicitBranch ?? (prBranch || undefined),
        explicitPrNum ?? undefined,
      );
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to fetch merged PR." });
        return;
      }
      setFetchedPrData(res.data);
      setPrBranch(res.data.selectedBranch);
      setPrNumberFilter(res.data.latestPr?.number ?? null);
      setRepoRefsMap((prev) => ({
        ...prev,
        [prRepoId]: {
          repositoryId: res.data!.repositoryId,
          fullName: res.data!.fullName,
          defaultBranch: res.data!.defaultBranch,
          branches: res.data!.branches,
          tags: res.data!.tags,
        },
      }));
    });
  }

  function handleGenerateFromFetchedPr() {
    if (!prRepoId || !prBranch) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await createReleaseFromPrAction({
        repositoryId: prRepoId,
        branch: prBranch,
        prNumber: fetchedPrData?.latestPr?.number ?? null,
      });
      if (!res.success || !res.data?.id) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to generate release notes from PR.",
        });
        return;
      }
      router.push(`/releases/${res.data.id}`);
    });
  }

  function handleToggleWebhook(
    repo: ReleasesWorkspaceData["repositories"][number],
    nextEnabled: boolean,
    branchesToUse?: string[],
  ) {
    setFeedback(null);
    const actualBranches =
      branchesToUse ??
      (repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
        ? repo.autoReleaseBranches
        : [repo.defaultBranch]);

    startTransition(async () => {
      const res = await updateRepoAutomationAction(repo.id, {
        autoReleaseOnPush: nextEnabled,
        autoReleaseBranches: nextEnabled ? actualBranches : [],
        autoPublishToGitHub: repo.autoPublishToGitHub ?? true,
        autoReleaseNotify: repo.autoReleaseNotify ?? true,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to update webhook settings." });
        return;
      }
      setEditingRepoId(null);
      setFeedback({
        type: "success",
        message:
          res.data?.webhookNotice ||
          (nextEnabled
            ? `Webhook release notes enabled for ${repo.fullName}.`
            : `Webhook release notes disabled for ${repo.fullName}.`),
      });
      router.refresh();
    });
  }

  function handleOpenBranchEditor(repo: ReleasesWorkspaceData["repositories"][number]) {
    setEditingRepoId(repo.id);
    setSelectedBranches(
      repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
        ? repo.autoReleaseBranches
        : [repo.defaultBranch],
    );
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
      router.refresh();
    });
  }

  function handleSearchChangelog() {
    startTransition(async () => {
      const res = await searchChangelogAction({
        q: changelogSearch,
        projectId: changelogProject,
      });
      if (res.success && res.data) {
        setChangelogItems(res.data);
      }
    });
  }

  const publishedDefaultChangelog = useMemo(
    () =>
      initialData.releases.filter(
        (r) =>
          r.status === "PUBLISHED" ||
          r.status === "PARTIALLY_PUBLISHED" ||
          r.status === "APPROVED",
      ),
    [initialData.releases],
  );

  const visibleChangelog = changelogItems ?? publishedDefaultChangelog;

  return (
    <div className="space-y-8">
      <MetricStrip
        items={[
          { label: "Total Releases", value: initialData.stats.total },
          { label: "Drafts", value: initialData.stats.drafts },
          { label: "Awaiting Review", value: initialData.stats.awaitingApproval },
          { label: "Published", value: initialData.stats.published },
        ]}
      />

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="releases">Releases</TabsTrigger>
            <TabsTrigger value="fetch-pr">Fetch Merged PR</TabsTrigger>
            <TabsTrigger value="webhooks">Webhook Setup</TabsTrigger>
            <TabsTrigger value="changelog">Changelog</TabsTrigger>
          </TabsList>

          {canEdit && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab("fetch-pr")}
              >
                <GitPullRequest className="mr-1.5 h-3.5 w-3.5" />
                From Latest PR
              </Button>
              <Button size="sm" onClick={handleOpenCreateDialog}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Release
              </Button>
            </div>
          )}
        </div>

        {/* TAB 1: Releases List */}
        <TabsContent value="releases" className="space-y-5">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search release name, version, or branch..."
                className="pl-8"
              />
            </div>
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Projects</SelectItem>
                {initialData.projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="NOTES_GENERATED">Notes Generated</SelectItem>
                <SelectItem value="UNDER_REVIEW">Under Review</SelectItem>
                <SelectItem value="APPROVED">Approved</SelectItem>
                <SelectItem value="PUBLISHED">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredReleases.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No releases yet"
              description="Use Fetch Merged PR to generate AI release notes from your latest merged PR, or create a manual release."
              action={
                canEdit ? (
                  <Button size="sm" onClick={() => setActiveTab("fetch-pr")}>
                    Fetch Latest Merged PR
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <HairlineList>
              {filteredReleases.map((rel) => (
                <div
                  key={rel.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/releases/${rel.id}`}
                        className="text-sm font-semibold text-foreground hover:underline"
                      >
                        {rel.name}
                      </Link>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {rel.version}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${STATUS_BADGE[rel.status]}`}
                      >
                        {rel.status.replace(/_/g, " ")}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {rel.environment}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {rel.project.code} · {rel.repository?.fullName ?? "Project"} · branch{" "}
                      <span className="font-mono">{rel.sourceBranch ?? "—"}</span> ·{" "}
                      {rel._count.changes} changes · {formatDate(rel.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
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

        {/* TAB 2: Manual Fetch Latest Merged PR */}
        <TabsContent value="fetch-pr" className="space-y-6">
          {initialData.repositories.length === 0 ? (
            <EmptySection
              icon={GitPullRequest}
              title="No GitHub repositories connected"
              description="Connect a GitHub repository inside a Project first to inspect branches and merged PRs."
              action={
                <Button size="sm" asChild>
                  <Link href="/projects">Open Projects</Link>
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid gap-3 rounded-lg border border-border bg-card p-4 md:grid-cols-4">
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="text-xs">Repository (Project)</Label>
                  <Select
                    value={prRepoId}
                    onValueChange={(id) => {
                      setPrRepoId(id);
                      const r = initialData.repositories.find((x) => x.id === id);
                      const branch = r?.defaultBranch ?? "";
                      setPrBranch(branch);
                      setFetchedPrData(null);
                      setPrNumberFilter(null);
                      void ensureRepoRefsLoaded(id);
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                      <SelectValue placeholder="Choose repository" />
                    </SelectTrigger>
                    <SelectContent>
                      {initialData.repositories.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.project ? `[${r.project.code}] ` : ""}
                          {r.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Target Branch</Label>
                  <Select
                    value={prBranch}
                    onValueChange={(val) => {
                      setPrBranch(val);
                      setPrNumberFilter(null);
                    }}
                  >
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                      <SelectValue placeholder="Branch" />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        repoRefsMap[prRepoId]?.branches ??
                        (prBranch ? [prBranch] : [])
                      ).map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end">
                  <Button
                    className="w-full"
                    disabled={isPending || !prRepoId}
                    onClick={() => handleFetchLatestPr()}
                  >
                    {isPending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Fetch Latest Merged PR
                  </Button>
                </div>
              </div>

              {fetchedPrData && (
                <div className="space-y-5">
                  {fetchedPrData.recentMergedPrs.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-muted-foreground">
                        Showing merged PRs into{" "}
                        <strong className="font-mono text-foreground">
                          {fetchedPrData.selectedBranch}
                        </strong>{" "}
                        of <span className="font-mono">{fetchedPrData.fullName}</span>
                      </p>
                      <div className="w-full sm:w-80">
                        <Select
                          value={prNumberFilter ? String(prNumberFilter) : ""}
                          onValueChange={(val) => {
                            const num = Number(val);
                            setPrNumberFilter(num);
                            handleFetchLatestPr(fetchedPrData.selectedBranch, num);
                          }}
                        >
                          <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                            <SelectValue placeholder="Select merged PR" />
                          </SelectTrigger>
                          <SelectContent>
                            {fetchedPrData.recentMergedPrs.map((pr) => (
                              <SelectItem key={pr.number} value={String(pr.number)}>
                                #{pr.number} · {pr.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}

                  {fetchedPrData.latestPr ? (
                    <div className="space-y-4 rounded-lg border border-border bg-card p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="font-mono text-xs">
                              PR #{fetchedPrData.latestPr.number}
                            </Badge>
                            <span className="font-mono text-xs text-muted-foreground">
                              {fetchedPrData.latestPr.headBranch} →{" "}
                              {fetchedPrData.latestPr.baseBranch}
                            </span>
                            {fetchedPrData.latestPr.mergedAt && (
                              <span className="text-xs text-muted-foreground">
                                · merged {formatDate(fetchedPrData.latestPr.mergedAt)}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-semibold">
                            {fetchedPrData.latestPr.title}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Author: @{fetchedPrData.latestPr.author} ·{" "}
                            <a
                              href={fetchedPrData.latestPr.htmlUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              View on GitHub <ExternalLink className="h-3 w-3" />
                            </a>
                          </p>
                        </div>

                        {canEdit && (
                          <Button
                            disabled={isPending}
                            onClick={handleGenerateFromFetchedPr}
                          >
                            {isPending ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Generate Release Notes
                          </Button>
                        )}
                      </div>

                      {fetchedPrData.latestPr.body && (
                        <div className="rounded-md border border-border/70 bg-muted/20 p-3 text-xs whitespace-pre-wrap text-muted-foreground">
                          {fetchedPrData.latestPr.body}
                        </div>
                      )}

                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Commits in PR ({fetchedPrData.latestPr.commits.length})
                        </p>
                        <HairlineList>
                          {fetchedPrData.latestPr.commits.map((c) => (
                            <div
                              key={c.sha}
                              className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                            >
                              <span className="truncate">{c.message.split("\n")[0]}</span>
                              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                {c.sha.slice(0, 7)} · @{c.author}
                              </span>
                            </div>
                          ))}
                        </HairlineList>
                      </div>

                      {fetchedPrData.linkedWorkItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Linked Azure Work Items
                          </p>
                          <HairlineList>
                            {fetchedPrData.linkedWorkItems.map((wi) => (
                              <div
                                key={wi.externalId}
                                className="flex items-center justify-between px-3.5 py-2 text-xs"
                              >
                                <span className="truncate font-medium">
                                  AB#{wi.externalId} · {wi.title}
                                </span>
                                <Badge variant="outline" className="text-[10px]">
                                  {wi.state}
                                </Badge>
                              </div>
                            ))}
                          </HairlineList>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-lg border border-border bg-card p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold">
                            No merged PRs found targeting {fetchedPrData.selectedBranch}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {fetchedPrData.recentCommits.length} recent direct commit(s) found on{" "}
                            <span className="font-mono">{fetchedPrData.selectedBranch}</span>.
                          </p>
                        </div>
                        {canEdit && fetchedPrData.recentCommits.length > 0 && (
                          <Button disabled={isPending} onClick={handleGenerateFromFetchedPr}>
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            Generate Notes from Branch Commits
                          </Button>
                        )}
                      </div>
                      {fetchedPrData.recentCommits.length > 0 && (
                        <HairlineList>
                          {fetchedPrData.recentCommits.map((c) => (
                            <div
                              key={c.sha}
                              className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                            >
                              <span className="truncate">{c.message}</span>
                              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                {c.shortSha} · @{c.author}
                              </span>
                            </div>
                          ))}
                        </HairlineList>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* TAB 3: Webhook-Only Auto-Release Setup */}
        <TabsContent value="webhooks" className="space-y-5">
          <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
            Webhook receiver endpoint:{" "}
            <code className="font-mono text-foreground">/api/releases/webhooks/github</code>{" "}
            (events: <code className="font-mono">pull_request</code> &amp;{" "}
            <code className="font-mono">push</code>). No background polling is used — release notes
            generate only when GitHub fires a webhook on your watched branches.
          </div>

          {initialData.repositories.length === 0 ? (
            <EmptySection
              icon={Webhook}
              title="No connected repositories"
              description="Connect repositories inside a Project to configure webhook release automation."
            />
          ) : (
            <HairlineList>
              {initialData.repositories.map((repo) => {
                const isEditing = editingRepoId === repo.id;
                const liveBranches = repoRefsMap[repo.id]?.branches ?? [repo.defaultBranch];
                const watched =
                  repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
                    ? repo.autoReleaseBranches
                    : [repo.defaultBranch];

                return (
                  <div key={repo.id} className="space-y-3 px-4 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-mono text-xs font-semibold">{repo.fullName}</span>
                          {repo.project && (
                            <Badge variant="outline" className="text-[10px]">
                              {repo.project.code}
                            </Badge>
                          )}
                          <Badge
                            variant={repo.autoReleaseOnPush ? "default" : "secondary"}
                            className="text-[10px]"
                          >
                            {repo.autoReleaseOnPush ? "Webhook Active" : "Disabled"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Default branch: <span className="font-mono">{repo.defaultBranch}</span> ·
                          Watched branches:{" "}
                          <span className="font-mono text-foreground">{watched.join(", ")}</span>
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
                            {isEditing ? "Close Branches" : "Select Branches"}
                          </Button>
                          <Button
                            size="sm"
                            variant={repo.autoReleaseOnPush ? "outline" : "default"}
                            disabled={isPending}
                            onClick={() =>
                              handleToggleWebhook(repo, !repo.autoReleaseOnPush)
                            }
                          >
                            {repo.autoReleaseOnPush ? "Disable Webhook" : "Enable Webhook"}
                          </Button>
                        </div>
                      )}
                    </div>

                    {isEditing && (
                      <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3 text-xs">
                        <p className="font-medium">
                          Select actual GitHub branches in {repo.fullName} to watch:
                        </p>
                        <div className="flex flex-wrap gap-2">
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
                                className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                                  checked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {branch}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            disabled={isPending || selectedBranches.length === 0}
                            onClick={() =>
                              handleToggleWebhook(repo, true, selectedBranches)
                            }
                          >
                            Save &amp; Enable Webhook
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </HairlineList>
          )}
        </TabsContent>

        {/* TAB 4: Changelog */}
        <TabsContent value="changelog" className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={changelogSearch}
                onChange={(e) => setChangelogSearch(e.target.value)}
                placeholder="Search versions, features, or fixes..."
                className="pl-8"
              />
            </div>
            <div className="w-56">
              <Select value={changelogProject} onValueChange={setChangelogProject}>
                <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue placeholder="All Projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Projects</SelectItem>
                  {initialData.projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                        className="text-sm font-semibold hover:underline"
                      >
                        {rel.project.code} {rel.version} — {rel.name}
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

      {/* Create Manual Release Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Release</DialogTitle>
            <DialogDescription>
              Pick a project, repository, and branch to collect merged PRs and commits.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRelease} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select
                  value={relProjectId}
                  onValueChange={(pid) => {
                    setRelProjectId(pid);
                    const first = initialData.repositories.find((r) => r.projectId === pid);
                    setRelRepoId(first?.id ?? "NONE");
                    setRelBranch(first?.defaultBranch ?? "");
                    if (first?.id) void ensureRepoRefsLoaded(first.id);
                  }}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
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
              <div className="space-y-1.5">
                <Label>Repository</Label>
                <Select
                  value={relRepoId}
                  onValueChange={(rid) => {
                    setRelRepoId(rid);
                    const found = initialData.repositories.find((r) => r.id === rid);
                    setRelBranch(found?.defaultBranch ?? "");
                    if (rid !== "NONE") void ensureRepoRefsLoaded(rid);
                  }}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {selectedProjectRepos.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Release Name</Label>
                <Input
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
                  placeholder="Sprint 14 Release"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Version</Label>
                <Input
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="1.0.0"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={relType} onValueChange={(v) => setRelType(v as ProjectReleaseType)}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MAJOR">Major</SelectItem>
                    <SelectItem value="MINOR">Minor</SelectItem>
                    <SelectItem value="PATCH">Patch</SelectItem>
                    <SelectItem value="HOTFIX">Hotfix</SelectItem>
                    <SelectItem value="BETA">Beta</SelectItem>
                    <SelectItem value="INTERNAL">Internal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Environment</Label>
                <Select
                  value={relEnv}
                  onValueChange={(v) => setRelEnv(v as ProjectReleaseEnvironment)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DEVELOPMENT">Development</SelectItem>
                    <SelectItem value="STAGING">Staging</SelectItem>
                    <SelectItem value="PRODUCTION">Production</SelectItem>
                    <SelectItem value="INTERNAL">Internal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Select value={relBranch} onValueChange={setRelBranch} disabled={relRepoId === "NONE"}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      repoRefsMap[relRepoId]?.branches ??
                      (relBranch ? [relBranch] : [])
                    ).map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Create &amp; Collect
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
