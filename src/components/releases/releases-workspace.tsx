"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  GitBranch,
  GitCompare,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Trash2,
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
import { Textarea } from "@/components/ui/textarea";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  compareReleasesAction,
  createReleaseAction,
  createReleaseTemplateAction,
  deleteReleaseAction,
  deleteReleaseTemplateAction,
  simulatePushAutoReleaseAction,
  updateRepoAutomationAction,
} from "@/lib/actions/releases";
import type {
  DeploymentState,
  ProjectReleaseEnvironment,
  ProjectReleaseStatus,
  ProjectReleaseType,
  ReleaseComparisonResponse,
  ReleaseNoteAudience,
  ReleasesWorkspaceData,
} from "@/lib/services/releases";

const RELEASE_STATUS_STYLES: Record<ProjectReleaseStatus, string> = {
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

const DEPLOYMENT_STYLES: Record<DeploymentState, string> = {
  NOT_DEPLOYED: "bg-muted text-muted-foreground border-border",
  DEPLOYING: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30",
  DEPLOYED: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  FAILED: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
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
  const [activeTab, setActiveTab] = useState("overview");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  // Filters
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [changelogSearch, setChangelogSearch] = useState("");
  const [changelogProject, setChangelogProject] = useState("ALL");

  // Create Release dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [relProjectId, setRelProjectId] = useState(initialData.projects[0]?.id ?? "");
  const [relRepoId, setRelRepoId] = useState("NONE");
  const [relName, setRelName] = useState("");
  const [relVersion, setRelVersion] = useState("1.0.0");
  const [relType, setRelType] = useState<ProjectReleaseType>("MINOR");
  const [relEnv, setRelEnv] = useState<ProjectReleaseEnvironment>("PRODUCTION");
  const [relBranch, setRelBranch] = useState("main");
  const [relPrevVersion, setRelPrevVersion] = useState("");
  const [relTargetTag, setRelTargetTag] = useState("");
  const [autoCollect, setAutoCollect] = useState(true);

  // Template dialog
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplAudience, setTplAudience] = useState<ReleaseNoteAudience>("INTERNAL");
  const [tplBody, setTplBody] = useState(
    "# {{ProjectName}} {{ReleaseVersion}}\n\n## Release Summary\n{{ReleaseSummary}}\n\n## New Features\n{{NewFeatures}}\n\n## Bug Fixes\n{{BugFixes}}",
  );
  const [tplRequireApproval, setTplRequireApproval] = useState(true);

  // Compare state
  const [compareBaseId, setCompareBaseId] = useState(initialData.releases[1]?.id ?? "");
  const [compareTargetId, setCompareTargetId] = useState(initialData.releases[0]?.id ?? "");
  const [comparison, setComparison] = useState<ReleaseComparisonResponse | null>(null);

  // Push auto-release simulator state
  const [pushTestOpen, setPushTestOpen] = useState(false);
  const [pushRepoId, setPushRepoId] = useState(initialData.repositories[0]?.id ?? "");
  const [pushBranch, setPushBranch] = useState("main");
  const [pushCommitMsg, setPushCommitMsg] = useState(
    "feat: added automated release note dispatch on branch push",
  );

  const projectRepos = useMemo(() => {
    return initialData.repositories.filter(
      (r) => !relProjectId || r.projectId === relProjectId || r.projectId === null,
    );
  }, [initialData.repositories, relProjectId]);

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialData.releases.filter((r) => {
      if (projectFilter !== "ALL" && r.project.id !== projectFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.version} ${r.project.name} ${r.project.code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialData.releases, projectFilter, statusFilter, searchQuery]);

  const changelogReleases = useMemo(() => {
    const q = changelogSearch.trim().toLowerCase();
    return initialData.releases.filter((r) => {
      if (
        r.status !== "PUBLISHED" &&
        r.status !== "PARTIALLY_PUBLISHED" &&
        r.status !== "APPROVED"
      ) {
        return false;
      }
      if (changelogProject !== "ALL" && r.project.id !== changelogProject) return false;
      if (q) {
        const noteText = r.notes.map((n) => `${n.title} ${n.markdownContent}`).join(" ");
        const hay = `${r.name} ${r.version} ${r.project.name} ${noteText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialData.releases, changelogProject, changelogSearch]);

  function handleProjectPick(nextProjectId: string) {
    setRelProjectId(nextProjectId);
    const proj = initialData.projects.find((p) => p.id === nextProjectId);
    const defaultRepo = proj?.repositories?.[0];
    setRelRepoId(defaultRepo?.id ?? "NONE");
    setRelBranch(defaultRepo?.defaultBranch ?? "main");
    if (proj && !relName.trim()) {
      setRelName(`${proj.name} Release`);
    }
  }

  function handleCreateRelease() {
    if (!relProjectId || !relName.trim() || !relVersion.trim()) {
      setFeedback({ type: "error", message: "Project, release name, and version are required." });
      return;
    }
    startTransition(async () => {
      const res = await createReleaseAction({
        projectId: relProjectId,
        name: relName.trim(),
        version: relVersion.trim(),
        releaseType: relType,
        environment: relEnv,
        repositoryId: relRepoId === "NONE" ? null : relRepoId,
        sourceBranch: relBranch.trim() || null,
        previousVersion: relPrevVersion.trim() || null,
        targetTag: relTargetTag.trim() || null,
        autoCollect,
      });
      if (!res.success || !res.data?.id) {
        setFeedback({ type: "error", message: res.error ?? "Failed to create release." });
        return;
      }
      setCreateOpen(false);
      router.push(`/releases/${res.data.id}`);
    });
  }

  function handleCompare() {
    if (!compareBaseId || !compareTargetId || compareBaseId === compareTargetId) {
      setFeedback({ type: "error", message: "Select two distinct releases to compare." });
      return;
    }
    startTransition(async () => {
      const res = await compareReleasesAction(compareBaseId, compareTargetId);
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Comparison failed." });
        return;
      }
      setComparison(res.data);
    });
  }

  function handleCreateTemplate() {
    if (!tplName.trim() || !tplBody.trim()) {
      setFeedback({ type: "error", message: "Template name and body are required." });
      return;
    }
    startTransition(async () => {
      const res = await createReleaseTemplateAction({
        name: tplName.trim(),
        description: tplDesc.trim() || null,
        defaultAudience: tplAudience,
        templateBody: tplBody.trim(),
        requireApproval: tplRequireApproval,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to create template." });
        return;
      }
      setFeedback({ type: "success", message: "Release template created." });
      setTplOpen(false);
      setTplName("");
      setTplDesc("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Release Notes & Publishing
          </h1>
          <p className="text-sm text-muted-foreground">
            Collect changes from GitHub and Azure Boards, generate AI release notes, review, and
            publish across GitHub Releases, Email, Teams, and the Changelog.
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" onClick={() => setCreateOpen(true)} disabled={isPending}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Release
            </Button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2 text-xs ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 cursor-pointer font-medium opacity-75 hover:opacity-100"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="releases">Releases</TabsTrigger>
          <TabsTrigger value="changelog">Changelog</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="compare">Compare</TabsTrigger>
          <TabsTrigger value="automation">Auto-Push</TabsTrigger>
        </TabsList>

        {/* OVERVIEW */}
        <TabsContent value="overview" className="space-y-6">
          <MetricStrip
            items={[
              { label: "Total Releases", value: initialData.stats.total },
              { label: "Drafts / Preparing", value: initialData.stats.drafts },
              {
                label: "Awaiting Approval",
                value: initialData.stats.awaitingApproval,
                tone: "warning",
              },
              {
                label: "Published",
                value: initialData.stats.published,
                tone: "success",
              },
            ]}
          />

          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Releases</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("releases")}
                  className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
                >
                  View all
                </button>
              </div>
              <HairlineList>
                {initialData.releases.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">
                    No releases yet. Create a release to collect PRs and Azure work items.
                  </p>
                ) : (
                  initialData.releases.slice(0, 5).map((rel) => (
                    <Link
                      key={rel.id}
                      href={`/releases/${rel.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {rel.project.code} {rel.version}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {rel.environment}
                          </Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {rel.name} · {rel._count.changes} change(s)
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-[11px] ${RELEASE_STATUS_STYLES[rel.status]}`}
                      >
                        {rel.status.replace(/_/g, " ")}
                      </Badge>
                    </Link>
                  ))
                )}
              </HairlineList>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Publishing Activity</h2>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Sparkles className="h-3 w-3" />
                  {initialData.groqConfigured ? "Groq AI Ready" : "AI Fallback Mode"}
                </span>
              </div>
              <HairlineList>
                {initialData.recentPublications.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">
                    No release publications recorded yet.
                  </p>
                ) : (
                  initialData.recentPublications.slice(0, 5).map((pub) => (
                    <Link
                      key={pub.id}
                      href={`/releases/${pub.release.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {pub.release.project.code} {pub.release.version} — {pub.targetName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {pub.targetType.replace(/_/g, " ")} · {formatDate(pub.createdAt)}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          pub.status === "PUBLISHED"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : pub.status === "FAILED"
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground"
                        }
                      >
                        {pub.status}
                      </Badge>
                    </Link>
                  ))
                )}
              </HairlineList>
            </div>
          </div>
        </TabsContent>

        {/* RELEASES LIST */}
        <TabsContent value="releases" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search version or release..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="w-48">
              <Select value={projectFilter} onValueChange={setProjectFilter}>
                <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                  <SelectValue placeholder="All projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Projects</SelectItem>
                  {initialData.projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-44">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="COLLECTING_CHANGES">Collecting Changes</SelectItem>
                  <SelectItem value="NOTES_GENERATED">Notes Generated</SelectItem>
                  <SelectItem value="UNDER_REVIEW">Under Review</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="PUBLISHED">Published</SelectItem>
                  <SelectItem value="PARTIALLY_PUBLISHED">Partially Published</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {filteredReleases.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No releases found"
              description="Create a release to collect commits, PRs, and Azure DevOps work items."
              action={
                canEdit ? (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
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
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <Link href={`/releases/${rel.id}`} className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {rel.project.name} · {rel.version}
                      </span>
                      <Badge variant="outline" className="text-[11px]">
                        {rel.releaseType}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {rel.environment}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[11px] ${RELEASE_STATUS_STYLES[rel.status]}`}
                      >
                        {rel.status.replace(/_/g, " ")}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[11px] ${DEPLOYMENT_STYLES[rel.deploymentStatus]}`}
                      >
                        {rel.deploymentStatus.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {rel.name}
                      {rel.repository ? ` · ${rel.repository.fullName}` : ""}
                      {` · ${rel._count.changes} change(s) · ${rel._count.notes} note variant(s)`}
                    </p>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/releases/${rel.id}`}>
                        Open
                        <ArrowRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await deleteReleaseAction(rel.id);
                            if (!res.success) {
                              setFeedback({ type: "error", message: res.error ?? "Delete failed" });
                              return;
                            }
                            setFeedback({ type: "success", message: "Release deleted." });
                            router.refresh();
                          });
                        }}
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

        {/* SEARCHABLE CHANGELOG */}
        <TabsContent value="changelog" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={changelogSearch}
                onChange={(e) => setChangelogSearch(e.target.value)}
                placeholder="Search features, fixes, version, AB#..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="w-52">
              <Select value={changelogProject} onValueChange={setChangelogProject}>
                <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Projects</SelectItem>
                  {initialData.projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {changelogReleases.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No published or approved releases in changelog yet"
              description="Approve or publish a release to populate the searchable engineering changelog."
            />
          ) : (
            <div className="space-y-5">
              {changelogReleases.map((rel) => {
                const note = rel.notes[0];
                return (
                  <div
                    key={rel.id}
                    className="rounded-lg border border-border/60 bg-background p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/releases/${rel.id}`}
                          className="text-base font-semibold text-foreground hover:underline"
                        >
                          {rel.project.name} {rel.version}
                        </Link>
                        <Badge variant="outline" className="text-[11px]">
                          {rel.environment}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[11px] ${RELEASE_STATUS_STYLES[rel.status]}`}
                        >
                          {rel.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(rel.publishedAt ?? rel.updatedAt)}
                      </span>
                    </div>
                    {note ? (
                      <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-foreground/90">
                        {note.markdownContent}
                      </pre>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {rel.name} — {rel._count.changes} change(s) collected.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TEMPLATES */}
        <TabsContent value="templates" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Reusable release note structures for Standard, Hotfix, Major, Technical, and
              Customer releases.
            </p>
            {canEdit && (
              <Button size="sm" onClick={() => setTplOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Template
              </Button>
            )}
          </div>

          <HairlineList>
            {initialData.templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{tpl.name}</span>
                    <Badge variant="outline" className="text-[11px]">
                      {tpl.defaultAudience}
                    </Badge>
                    {tpl.isSystem && (
                      <Badge variant="secondary" className="text-[11px]">
                        Starter
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {tpl.description ?? "Custom release template"}
                  </p>
                </div>
                {canEdit && !tpl.isSystem && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600"
                    disabled={isPending}
                    onClick={() => {
                      startTransition(async () => {
                        const res = await deleteReleaseTemplateAction(tpl.id);
                        if (!res.success) {
                          setFeedback({ type: "error", message: res.error ?? "Delete failed" });
                          return;
                        }
                        router.refresh();
                      });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </HairlineList>
        </TabsContent>

        {/* COMPARE RELEASES */}
        <TabsContent value="compare" className="space-y-5">
          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border/60 bg-background p-4">
            <div className="w-full space-y-1 sm:w-64">
              <Label className="text-xs text-muted-foreground">Base Release</Label>
              <Select value={compareBaseId} onValueChange={setCompareBaseId}>
                <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue placeholder="Choose base release" />
                </SelectTrigger>
                <SelectContent>
                  {initialData.releases.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.project.code} {r.version} ({r.environment})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-full space-y-1 sm:w-64">
              <Label className="text-xs text-muted-foreground">Target Release</Label>
              <Select value={compareTargetId} onValueChange={setCompareTargetId}>
                <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue placeholder="Choose target release" />
                </SelectTrigger>
                <SelectContent>
                  {initialData.releases.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.project.code} {r.version} ({r.environment})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" onClick={handleCompare} disabled={isPending}>
              <GitCompare className="mr-1.5 h-3.5 w-3.5" />
              Compare
            </Button>
          </div>

          {comparison && (
            <div className="space-y-4">
              <MetricStrip
                items={[
                  {
                    label: "Base",
                    value: `${comparison.base.project.code} ${comparison.base.version}`,
                  },
                  {
                    label: "Target",
                    value: `${comparison.target.project.code} ${comparison.target.version}`,
                  },
                  {
                    label: "Added Changes",
                    value: comparison.summary.addedCount,
                    tone: "success",
                  },
                  {
                    label: "Removed / Not in Target",
                    value: comparison.summary.removedCount,
                  },
                ]}
              />

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    New in {comparison.target.version}
                  </h3>
                  <HairlineList>
                    {comparison.added.length === 0 ? (
                      <p className="p-4 text-xs text-muted-foreground">No new changes detected.</p>
                    ) : (
                      comparison.added.map((c) => (
                        <div key={c.id} className="px-4 py-2.5 text-xs">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[10px]">
                              {c.category.replace(/_/g, " ")}
                            </Badge>
                            {c.externalRef && (
                              <span className="font-mono text-muted-foreground">
                                {c.externalRef}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-medium text-foreground">{c.title}</p>
                        </div>
                      ))
                    )}
                  </HairlineList>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Only in {comparison.base.version}
                  </h3>
                  <HairlineList>
                    {comparison.removed.length === 0 ? (
                      <p className="p-4 text-xs text-muted-foreground">None.</p>
                    ) : (
                      comparison.removed.map((c) => (
                        <div key={c.id} className="px-4 py-2.5 text-xs">
                          <Badge variant="outline" className="text-[10px]">
                            {c.category.replace(/_/g, " ")}
                          </Badge>
                          <p className="mt-1 font-medium text-foreground">{c.title}</p>
                        </div>
                      ))
                    )}
                  </HairlineList>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* AUTO-PUSH & WEBHOOKS */}
        <TabsContent value="automation" className="space-y-5">
          <div className="flex flex-col gap-3 rounded-lg border border-border/60 bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Auto-Send Release Notes on Push or Merge
              </p>
              <p className="text-xs text-muted-foreground">
                Point your GitHub Repository Webhook (<code>push</code> / <code>pull_request</code>{" "}
                events) to{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
                  {(process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, "") ||
                    "http://localhost:4000") + "/api/releases/webhooks/github"}
                </code>
                . When enabled, pushes generate AI release notes and dispatch them to your
                project&apos;s Teams &amp; Email channels.
              </p>
            </div>
            {canEdit && initialData.repositories.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => setPushTestOpen(true)}
              >
                <Zap className="mr-1.5 h-3.5 w-3.5" />
                Test Push Auto-Note
              </Button>
            )}
          </div>

          {initialData.repositories.length === 0 ? (
            <EmptySection
              icon={GitBranch}
              title="No connected repositories"
              description="Connect a GitHub repository first to enable automatic push-to-release-notes delivery."
            />
          ) : (
            <HairlineList>
              {initialData.repositories.map((repo) => {
                const enabled = Boolean(repo.autoReleaseOnPush);
                const branches =
                  repo.autoReleaseBranches && repo.autoReleaseBranches.length > 0
                    ? repo.autoReleaseBranches
                    : ["main", "master", "staging", "dev"];
                return (
                  <div
                    key={repo.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-mono text-sm font-medium text-foreground">
                          {repo.fullName}
                        </span>
                        <Badge
                          variant={enabled ? "default" : "secondary"}
                          className="text-[11px]"
                        >
                          {enabled ? "Auto-Push Active" : "Disabled"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Watched branches: {branches.join(", ")}
                      </p>
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant={enabled ? "outline" : "default"}
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await updateRepoAutomationAction(repo.id, {
                              autoReleaseOnPush: !enabled,
                              autoReleaseBranches: branches,
                            });
                            if (!res.success) {
                              setFeedback({
                                type: "error",
                                message: res.error ?? "Failed to update repository automation",
                              });
                              return;
                            }
                            setFeedback({
                              type: "success",
                              message: !enabled
                                ? `Enabled auto-release on push for ${repo.fullName}.`
                                : `Disabled auto-release on push for ${repo.fullName}.`,
                            });
                            router.refresh();
                          });
                        }}
                      >
                        {enabled ? "Disable Auto-Push" : "Enable Auto-Push"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </HairlineList>
          )}
        </TabsContent>
      </Tabs>

      {/* TEST PUSH AUTO-NOTE MODAL */}
      <Dialog open={pushTestOpen} onOpenChange={setPushTestOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Test Push Auto-Release</DialogTitle>
            <DialogDescription>
              Simulate a GitHub push to generate AI release notes and dispatch them to connected
              Teams &amp; Email destinations.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Repository</Label>
                <Select value={pushRepoId} onValueChange={setPushRepoId}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {initialData.repositories.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Branch</Label>
                <Input
                  value={pushBranch}
                  onChange={(e) => setPushBranch(e.target.value)}
                  placeholder="main"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Commit / Merge Summary</Label>
              <Textarea
                rows={3}
                value={pushCommitMsg}
                onChange={(e) => setPushCommitMsg(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPushTestOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={isPending}
              onClick={() => {
                startTransition(async () => {
                  const res = await simulatePushAutoReleaseAction({
                    repositoryId: pushRepoId,
                    branch: pushBranch.trim() || "main",
                    commitMessage: pushCommitMsg.trim(),
                  });
                  if (!res.success || !res.data?.id) {
                    setFeedback({
                      type: "error",
                      message: res.error ?? "Push simulation failed",
                    });
                    return;
                  }
                  setPushTestOpen(false);
                  router.push(`/releases/${res.data.id}`);
                });
              }}
            >
              Generate &amp; Dispatch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE RELEASE MODAL */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Release</DialogTitle>
            <DialogDescription>
              Create a release record and automatically collect merged PRs, commits, and Azure
              Boards work items.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Project</Label>
                <Select value={relProjectId} onValueChange={handleProjectPick}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Choose project" />
                  </SelectTrigger>
                  <SelectContent>
                    {initialData.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Source Repository</Label>
                <Select value={relRepoId} onValueChange={setRelRepoId}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Optional repository" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Repository Linked</SelectItem>
                    {projectRepos.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Release Name</Label>
                <Input
                  value={relName}
                  onChange={(e) => setRelName(e.target.value)}
                  placeholder="e.g., Platform v2.4.0"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Version</Label>
                <Input
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="2.4.0"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Release Type</Label>
                <Select
                  value={relType}
                  onValueChange={(v) => setRelType(v as ProjectReleaseType)}
                >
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
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Environment</Label>
                <Select
                  value={relEnv}
                  onValueChange={(v) => setRelEnv(v as ProjectReleaseEnvironment)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRODUCTION">Production</SelectItem>
                    <SelectItem value="STAGING">Staging</SelectItem>
                    <SelectItem value="DEVELOPMENT">Development</SelectItem>
                    <SelectItem value="INTERNAL">Internal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Previous Tag / Ref</Label>
                <Input
                  value={relPrevVersion}
                  onChange={(e) => setRelPrevVersion(e.target.value)}
                  placeholder="v2.3.0 (optional)"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Target Tag / Branch</Label>
                <Input
                  value={relTargetTag || relBranch}
                  onChange={(e) => {
                    setRelTargetTag(e.target.value);
                    setRelBranch(e.target.value);
                  }}
                  placeholder="main or v2.4.0"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={autoCollect}
                onChange={(e) => setAutoCollect(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              Automatically collect GitHub PRs, commits, and Azure Boards work items now
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleCreateRelease}>
              Create Release
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE TEMPLATE MODAL */}
      <Dialog open={tplOpen} onOpenChange={setTplOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Release Template</DialogTitle>
            <DialogDescription>
              Define reusable section ordering and audience defaults.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Template Name</Label>
                <Input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Weekly Staging Release"
                />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Default Audience</Label>
                <Select
                  value={tplAudience}
                  onValueChange={(v) => setTplAudience(v as ReleaseNoteAudience)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INTERNAL">Internal</SelectItem>
                    <SelectItem value="TECHNICAL">Technical</SelectItem>
                    <SelectItem value="BUSINESS">Business</SelectItem>
                    <SelectItem value="USER_FACING">User-Facing</SelectItem>
                    <SelectItem value="EXECUTIVE">Executive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Input
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Short description (optional)"
            />
            <Textarea rows={6} value={tplBody} onChange={(e) => setTplBody(e.target.value)} />
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={tplRequireApproval}
                onChange={(e) => setTplRequireApproval(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              Require manager approval before publishing
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTplOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleCreateTemplate}>
              Create Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
