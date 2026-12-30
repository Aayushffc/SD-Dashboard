"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  FlaskConical,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  Loader2,
  Network,
  Pencil,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Webhook,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { MarkdownEditor } from "@/components/documentation/markdown-editor";
import { DocVersionHistoryPanel } from "@/components/documentation/doc-version-history";
import { DiscoveredTestsTree } from "@/components/qa/discovered-tests-tree";
import { CiRunResultsPanel } from "@/components/qa/ci-run-results-panel";
import { MetricStrip } from "@/components/shared/metric-strip";
import { PageHeader } from "@/components/shared/page-header";
import {
  MarkdownDocPreviewBox,
  RepoFileTreeViewer,
} from "@/components/projects/repo-workbench-panels";
import {
  analyzeRepositoryPrAction,
  askRepositoryCodebaseAction,
  dispatchGitHubWorkflowAction,
  fetchGitHubRepoFileAction,
  fetchRepoCommitsAction,
  fetchRepoDocForEditAction,
  fetchRepoPullRequestsAction,
  fetchRepoSyncStatusAction,
  fetchRepoWorkflowRunsAction,
  importGitHubRepoDocsAction,
  proposeRepoDocPrAction,
  registerGitHubWebhookAction,
  rerunGitHubWorkflowRunAction,
  syncGitHubRepoAction,
} from "@/lib/actions/operations";
import {
  createIssueFromCiResultAction,
  detectRepositoryTestsAction,
  fetchGithubCiRunResultsAction,
  ingestGithubCiRunResultsAction,
} from "@/lib/actions/qa";
import { fetchGitHubReleasesAction } from "@/lib/actions/releases";
import { formatRelativeTime } from "@/lib/constants";
import type {
  AskCodebaseResponse,
  GitHubRepoWorkspaceData,
  GitHubWorkflowDef,
  RepoPullRequestAnalyzed,
} from "@/lib/services/operations";
import type { GitHubReleaseItem } from "@/lib/services/releases";
import type { QaTestRunItem } from "@/lib/services/qa";

interface RepositoryWorkspaceProps {
  projectId: string;
  data: GitHubRepoWorkspaceData;
  canManageIntegrations: boolean;
  canEditDocs: boolean;
  canManageRestricted?: boolean;
  initialTab?: string;
}

const VALID_TABS = new Set([
  "overview",
  "code",
  "docs",
  "prs",
  "git",
  "testing",
  "workflows",
  "releases",
  "dependencies",
  "config",
]);

export function RepositoryWorkspace({
  projectId,
  data,
  canManageIntegrations,
  canEditDocs,
  initialTab,
}: RepositoryWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ToastMessage | null>(null);
  const [activeTab, setActiveTab] = useState(
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "overview",
  );

  // Ask the Codebase Q&A
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askResult, setAskResult] = useState<AskCodebaseResponse | null>(null);

  // Code Explorer
  const [symbolFilter, setSymbolFilter] = useState<"KEY" | "ALL">("KEY");

  // Documentation Preview & PR Editor (Markdown only)
  const [selectedDocPaths, setSelectedDocPaths] = useState<string[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{ path: string; content: string } | null>(null);
  const [editingDocPath, setEditingDocPath] = useState<string | null>(null);
  const [docOriginalContent, setDocOriginalContent] = useState("");
  const [docDraftContent, setDocDraftContent] = useState("");
  const [docPrTitle, setDocPrTitle] = useState("");
  const [docPrSummary, setDocPrSummary] = useState("");
  const [docLinkedId, setDocLinkedId] = useState<string | null>(null);
  const [docEditorView, setDocEditorView] = useState<"edit" | "diff">("edit");
  const [historyDoc, setHistoryDoc] = useState<{
    id: string;
    version: number;
    filePath: string;
  } | null>(null);
  const [loadingDocEdit, setLoadingDocEdit] = useState(false);
  const [submittingDocPr, setSubmittingDocPr] = useState(false);

  // Pull Requests & Analysis
  const [prFilter, setPrFilter] = useState<"ALL" | "open" | "merged" | "closed">("ALL");
  const [analyzingPrNum, setAnalyzingPrNum] = useState<number | null>(null);
  const [extraPrPage, setExtraPrPage] = useState(1);
  const [loadingMorePrs, setLoadingMorePrs] = useState(false);
  const [hasMoreRemotePrs, setHasMoreRemotePrs] = useState(true);
  const [extraPrs, setExtraPrs] = useState<typeof data.pullRequests>([]);

  // Workflows & Testing dispatch + CI results
  const [dispatchWf, setDispatchWf] = useState<GitHubWorkflowDef | null>(null);
  const [dispatchBranch, setDispatchBranch] = useState(data.repository.defaultBranch);
  const [dispatchInputs, setDispatchInputs] = useState<Record<string, string>>({});
  const [selectedRunResults, setSelectedRunResults] = useState<QaTestRunItem | null>(null);
  const [loadingRunId, setLoadingRunId] = useState<string | null>(null);
  const [syncingRunResults, setSyncingRunResults] = useState(false);

  // Dependencies filter
  const [depQuery, setDepQuery] = useState("");

  // Commits & Branches exploration state
  const [commitBranch, setCommitBranch] = useState(data.repository.defaultBranch);
  const [remoteCommits, setRemoteCommits] = useState<Array<{
    id: string;
    sha: string;
    message: string;
    author: string | null;
    branch: string | null;
    htmlUrl: string;
    committedAt: string | null;
  }> | null>(null);
  const [commitPage, setCommitPage] = useState(1);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [hasMoreCommits, setHasMoreCommits] = useState(data.commits.length >= 25);
  const [branchSearch, setBranchSearch] = useState("");

  // Workflow runs pagination state
  const [remoteRuns, setRemoteRuns] = useState<GitHubRepoWorkspaceData["workflowRuns"] | null>(null);
  const [runsPage, setRunsPage] = useState(1);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [hasMoreRuns, setHasMoreRuns] = useState(data.workflowRuns.length >= 15);

  // In-workspace GitHub Releases explorer state
  const [ghReleases, setGhReleases] = useState<GitHubReleaseItem[] | null>(null);
  const [ghReleasesPage, setGhReleasesPage] = useState(1);
  const [ghReleasesHasMore, setGhReleasesHasMore] = useState(false);
  const [loadingGhReleases, setLoadingGhReleases] = useState(false);

  // Sync / Config state
  const [queued, setQueued] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{
    status: "idle" | "syncing" | "completed" | "failed";
    stage: number;
    totalStages: number;
    stageLabel: string;
    detail: string | null;
    processedFiles: number;
    totalFiles: number;
    discoveredTests: number;
    error: string | null;
  } | null>(null);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);

  const isIndexingInFlight =
    queued ||
    data.repository.indexingStatus === "INDEXING" ||
    syncProgress?.status === "syncing";

  useEffect(() => {
    if (!isIndexingInFlight) return;
    let active = true;
    const poll = () => {
      void fetchRepoSyncStatusAction(data.repository.id).then((res) => {
        if (!active || !res.ok) return;
        setSyncProgress(res);
        if (res.status === "completed") {
          setQueued(false);
          router.refresh();
        } else if (res.status === "failed") {
          setQueued(false);
          setFeedback({
            type: "error",
            message: res.error || "Repository sync failed.",
          });
          router.refresh();
        }
      });
    };
    poll();
    const timer = setInterval(poll, 1600);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isIndexingInFlight, data.repository.id, router]);

  const filteredPrs = useMemo(() => {
    const map = new Map<number, RepoPullRequestAnalyzed>();
    for (const pr of data.pullRequests) map.set(pr.prNumber, pr);
    for (const pr of extraPrs) {
      if (!map.has(pr.prNumber)) map.set(pr.prNumber, pr);
    }
    return Array.from(map.values())
      .filter((pr) =>
        prFilter === "ALL" ? true : pr.state.toLowerCase() === prFilter,
      )
      .sort((a, b) => b.prNumber - a.prNumber);
  }, [data.pullRequests, extraPrs, prFilter]);

  const filteredDeps = useMemo(() => {
    const q = depQuery.trim().toLowerCase();
    if (!q) return data.dependencies.edges;
    return data.dependencies.edges.filter(
      (e) =>
        e.sourcePath.toLowerCase().includes(q) ||
        e.targetPath.toLowerCase().includes(q) ||
        e.rawImport.toLowerCase().includes(q),
    );
  }, [data.dependencies.edges, depQuery]);

  async function handleAskCodebase(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setAsking(true);
    setFeedback(null);
    try {
      const res = await askRepositoryCodebaseAction(data.repository.id, q);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAskResult({
        answer: res.answer,
        traceChain: res.traceChain,
        sources: res.sources,
        usedAi: res.usedAi,
      });
    } finally {
      setAsking(false);
    }
  }

  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return data.branches;
    return data.branches.filter((b) => b.name.toLowerCase().includes(q));
  }, [data.branches, branchSearch]);

  const displayedCommits = remoteCommits ?? data.commits;
  const displayedRuns = remoteRuns ?? data.workflowRuns;

  async function handleCommitBranchChange(nextBranch: string) {
    setCommitBranch(nextBranch);
    setLoadingCommits(true);
    try {
      const res = await fetchRepoCommitsAction(data.repository.id, 1, nextBranch);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRemoteCommits(res.commits);
      setCommitPage(1);
      setHasMoreCommits(res.hasMore);
    } finally {
      setLoadingCommits(false);
    }
  }

  async function handleCommitPageChange(nextPage: number) {
    if (nextPage < 1) return;
    setLoadingCommits(true);
    try {
      const res = await fetchRepoCommitsAction(
        data.repository.id,
        nextPage,
        commitBranch,
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRemoteCommits(res.commits);
      setCommitPage(nextPage);
      setHasMoreCommits(res.hasMore);
    } finally {
      setLoadingCommits(false);
    }
  }

  async function handleWorkflowRunsPageChange(nextPage: number) {
    if (nextPage < 1) return;
    setLoadingRuns(true);
    try {
      const res = await fetchRepoWorkflowRunsAction(data.repository.id, nextPage, 15);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRemoteRuns(res.workflowRuns);
      setRunsPage(nextPage);
      setHasMoreRuns(res.hasMore);
    } finally {
      setLoadingRuns(false);
    }
  }

  async function handleFetchRepoReleases(page = 1, append = false) {
    setLoadingGhReleases(true);
    try {
      const res = await fetchGitHubReleasesAction(data.repository.id, page);
      if (!res.success || !res.data) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to fetch GitHub releases",
        });
        return;
      }
      const fetched = res.data.releases;
      setGhReleases((prev) =>
        append && prev ? [...prev, ...fetched] : fetched,
      );
      setGhReleasesPage(page);
      setGhReleasesHasMore(res.data.hasMore);
    } finally {
      setLoadingGhReleases(false);
    }
  }

  function handleSync() {
    setFeedback(null);
    startTransition(async () => {
      const res = await syncGitHubRepoAction(data.repository.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRemoteCommits(null);
      setCommitPage(1);
      setRemoteRuns(null);
      setRunsPage(1);
      setGhReleases(null);
      if (res.indexingQueued) {
        setQueued(true);
        setSyncProgress({
          status: "syncing",
          stage: 3,
          totalStages: 4,
          stageLabel: "Scanning file tree & extracting code/tests...",
          detail: null,
          processedFiles: 0,
          totalFiles: 0,
          discoveredTests: 0,
          error: null,
        });
      }
      setFeedback({
        type: "success",
        message: `Sync started for ${res.fullName} (${res.runsCount} runs, ${res.prsCount} PRs). Updating files, tests, and search index...`,
      });
    });
  }

  async function handleAnalyzePr(prNumber: number) {
    setAnalyzingPrNum(prNumber);
    setFeedback(null);
    try {
      const res = await analyzeRepositoryPrAction(data.repository.id, prNumber);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Analyzed PR #${prNumber} (${res.pr.riskLevel ?? "LOW"} risk).`,
      });
    } finally {
      setAnalyzingPrNum(null);
    }
  }

  async function handlePreviewDoc(filePath: string) {
    setHistoryDoc(null);
    const res = await fetchGitHubRepoFileAction(data.repository.id, filePath);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setPreviewDoc(res.file);
  }

  async function handleOpenDocEditor(filePath: string) {
    setHistoryDoc(null);
    setPreviewDoc(null);
    setLoadingDocEdit(true);
    setFeedback(null);
    try {
      const res = await fetchRepoDocForEditAction(data.repository.id, filePath);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setEditingDocPath(res.doc.filePath);
      setDocOriginalContent(res.doc.githubContent || res.doc.hubDocument?.content || "");
      setDocDraftContent(res.doc.hubDocument?.content || res.doc.githubContent || "");
      setDocLinkedId(res.doc.hubDocument?.id ?? null);
      setDocPrTitle(`docs: update ${res.doc.filePath}`);
      setDocPrSummary(`Update ${res.doc.filePath} from EngOps Hub`);
      setDocEditorView("edit");
    } finally {
      setLoadingDocEdit(false);
    }
  }

  async function handleSubmitDocPr(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDocPath) return;
    setSubmittingDocPr(true);
    setFeedback(null);
    try {
      const res = await proposeRepoDocPrAction(data.repository.id, {
        filePath: editingDocPath,
        content: docDraftContent,
        title: docPrTitle,
        summary: docPrSummary,
        documentId: docLinkedId,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: res.prUrl
          ? `Opened documentation PR #${res.prNumber} on ${res.prBranch}.`
          : "Documentation pull request submitted.",
      });
      setEditingDocPath(null);
    } finally {
      setSubmittingDocPr(false);
    }
  }

  function handleImportSelectedDocs() {
    if (selectedDocPaths.length === 0) return;
    startTransition(async () => {
      const res = await importGitHubRepoDocsAction(data.repository.id, selectedDocPaths);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setSelectedDocPaths([]);
      setFeedback({
        type: "success",
        message: `Imported ${res.importedCount} Markdown document(s) into EngOps Hub.`,
      });
    });
  }

  function handleImportAllDocs() {
    startTransition(async () => {
      const res = await importGitHubRepoDocsAction(data.repository.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setSelectedDocPaths([]);
      setFeedback({
        type: "success",
        message: `Imported all ${res.importedCount} Markdown document(s) into EngOps Hub.`,
      });
    });
  }

  async function handleLoadMorePrs() {
    const nextPage = extraPrPage + 1;
    setLoadingMorePrs(true);
    try {
      const apiState =
        prFilter === "open" ? "open" : prFilter === "closed" || prFilter === "merged" ? "closed" : "all";
      const res = await fetchRepoPullRequestsAction(data.repository.id, nextPage, apiState);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      const normalized: RepoPullRequestAnalyzed[] = res.pullRequests.map((p) => ({
        id: p.id,
        repositoryId: res.repositoryId,
        prNumber: p.prNumber,
        title: p.title,
        state: p.state,
        author: p.author,
        sourceBranch: p.sourceBranch,
        targetBranch: p.targetBranch,
        htmlUrl: p.htmlUrl,
        riskLevel: null,
        analysisSummary: null,
        affectedModules: [],
        existingTests: [],
        recommendedTests: [],
        relatedDocs: [],
        changedFiles: [],
        changedFilesCount: undefined,
        updatedAt: p.updatedAt,
      }));
      setExtraPrs((prev) => [...prev, ...normalized]);
      setExtraPrPage(nextPage);
      setHasMoreRemotePrs(res.hasMore);
    } finally {
      setLoadingMorePrs(false);
    }
  }

  async function handleRegisterWebhook() {
    setRegisteringWebhook(true);
    setFeedback(null);
    try {
      const res = await registerGitHubWebhookAction(data.repository.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Auto-Sync active (${res.webhookUrl}).` });
    } finally {
      setRegisteringWebhook(false);
    }
  }

  function handleDispatchWorkflow() {
    if (!dispatchWf) return;
    startTransition(async () => {
      const res = await dispatchGitHubWorkflowAction(
        data.repository.id,
        dispatchWf.id,
        dispatchBranch || data.repository.defaultBranch,
        dispatchInputs,
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setDispatchWf(null);
      setFeedback({
        type: "success",
        message: `Triggered "${dispatchWf.name}" on ${dispatchBranch}.`,
      });
    });
  }

  function handleRerun(runId: string, failedOnly = false) {
    startTransition(async () => {
      const res = await rerunGitHubWorkflowRunAction(data.repository.id, runId, failedOnly);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Re-run requested for workflow #${runId}.` });
    });
  }

  async function handleViewRunResults(githubRunId: string) {
    setLoadingRunId(githubRunId);
    setFeedback(null);
    try {
      const res = await fetchGithubCiRunResultsAction(data.repository.id, githubRunId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      if (!res.ingested && canManageIntegrations) {
        const ingested = await ingestGithubCiRunResultsAction(data.repository.id, githubRunId);
        if (ingested.ok) {
          setSelectedRunResults(ingested.run);
          return;
        }
      }
      setSelectedRunResults(res.run);
    } finally {
      setLoadingRunId(null);
    }
  }

  async function handleSyncRunResults(githubRunId: string) {
    setSyncingRunResults(true);
    setFeedback(null);
    try {
      const res = await ingestGithubCiRunResultsAction(data.repository.id, githubRunId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setSelectedRunResults(res.run);
      setFeedback({
        type: "success",
        message:
          res.run.totalCount > 0
            ? `Synced ${res.run.passedCount}/${res.run.totalCount} test result(s).`
            : "Synced workflow jobs and logs.",
      });
    } finally {
      setSyncingRunResults(false);
    }
  }

  const diffLines = useMemo(() => {
    if (!editingDocPath) return [];
    const orig = docOriginalContent.split("\n");
    const draft = docDraftContent.split("\n");
    const max = Math.max(orig.length, draft.length);
    const lines: Array<{ type: "same" | "add" | "del"; text: string }> = [];
    for (let i = 0; i < Math.min(max, 250); i += 1) {
      if (orig[i] === draft[i]) {
        if (orig[i] !== undefined) lines.push({ type: "same", text: orig[i] });
      } else {
        if (orig[i] !== undefined) lines.push({ type: "del", text: orig[i] });
        if (draft[i] !== undefined) lines.push({ type: "add", text: draft[i] });
      }
    }
    return lines;
  }, [editingDocPath, docOriginalContent, docDraftContent]);

  return (
    <div className="space-y-6 animate-enter">
      <FloatingToast toast={feedback} onDismiss={() => setFeedback(null)} />

      {/* Top Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <PageHeader
              title={data.repository.fullName}
              description={
                data.repository.description ||
                `Repository workspace inside ${data.repository.project?.name ?? "Project"}`
              }
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px]">
              {data.repository.defaultBranch}
            </Badge>
            {data.repository.language && (
              <Badge variant="secondary" className="text-[10px]">
                {data.repository.language}
              </Badge>
            )}
            {isIndexingInFlight ? (
              <Badge
                variant="outline"
                className="border-status-warning/30 bg-status-warning/10 text-[10px] text-status-warning"
              >
                <Loader2 className="mr-1 h-2.5 w-2.5 animate-spin" />
                Indexing in background
              </Badge>
            ) : data.freshness.indexedCommitSha ? (
              <Badge
                variant="outline"
                className={
                  data.freshness.isUpToDate
                    ? "border-status-success/30 bg-status-success/10 font-mono text-[10px] text-status-success"
                    : "border-status-warning/30 bg-status-warning/10 font-mono text-[10px] text-status-warning"
                }
              >
                {data.freshness.isUpToDate
                  ? `Fresh (${data.freshness.indexedCommitSha.slice(0, 7)})`
                  : `Indexed ${data.freshness.indexedCommitSha.slice(0, 7)}`}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                Not indexed
              </Badge>
            )}
            {data.repository.githubWebhookId && (
              <Badge
                variant="outline"
                className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
              >
                Auto-Sync On
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.projectRepositories && data.projectRepositories.length > 1 && (
            <Select
              value={data.repository.id}
              onValueChange={(nextRepoId) => {
                if (nextRepoId !== data.repository.id) {
                  router.push(`/projects/${projectId}/repos/${nextRepoId}?tab=${activeTab}`);
                }
              }}
            >
              <SelectTrigger className="h-8 w-[220px] text-xs [&>span]:truncate">
                <SelectValue placeholder="Switch repository" />
              </SelectTrigger>
              <SelectContent>
                {data.projectRepositories.map((repoOption) => (
                  <SelectItem key={repoOption.id} value={repoOption.id} className="font-mono text-xs">
                    {repoOption.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}?tab=repositories`}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Project Hub
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={data.repository.url} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              GitHub
            </a>
          </Button>
          {canManageIntegrations && (
            <Button
              size="sm"
              disabled={isPending || isIndexingInFlight}
              onClick={handleSync}
            >
              {isPending || isIndexingInFlight ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isIndexingInFlight || isPending ? "Syncing..." : "Sync"}
            </Button>
          )}
        </div>
      </div>

      {isIndexingInFlight && (
        <div className="space-y-2 rounded-lg border border-brand/30 bg-brand-muted/30 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-text" />
              <span className="font-medium text-foreground">
                Step {Math.max(1, syncProgress?.stage ?? 1)}/{syncProgress?.totalStages ?? 4} ·{" "}
                {syncProgress?.stageLabel || "Syncing repository..."}
              </span>
            </div>
            {syncProgress?.detail && (
              <span className="font-mono text-[11px] text-muted-foreground">
                {syncProgress.detail}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-brand transition-all duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    15,
                    Math.round(
                      ((syncProgress?.stage ?? 1) / (syncProgress?.totalStages ?? 4)) * 100,
                    ),
                  ),
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Key Metrics */}
      <MetricStrip
        items={[
          { label: "Total Files", value: data.summary.totalFiles },
          { label: "Test Files", value: data.summary.testFilesCount },
          { label: "Code Items", value: data.summary.symbolsCount },
        ]}
      />

      {/* 9-Tab Repository Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="code">Code Explorer</TabsTrigger>
          <TabsTrigger value="docs">Documentation</TabsTrigger>
          <TabsTrigger value="prs">Pull Requests</TabsTrigger>
          <TabsTrigger value="git">Commits &amp; Branches</TabsTrigger>
          <TabsTrigger value="testing">Testing</TabsTrigger>
          <TabsTrigger value="workflows">Workflows &amp; CI/CD</TabsTrigger>
          <TabsTrigger value="releases">Releases</TabsTrigger>
          <TabsTrigger value="dependencies">Dependencies</TabsTrigger>
          <TabsTrigger value="config">Configuration</TabsTrigger>
        </TabsList>

        {/* 1. OVERVIEW + SEARCH CODEBASE */}
        <TabsContent value="overview" className="space-y-6">
          <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-brand-text" />
                <h3 className="text-sm font-semibold text-foreground">
                  Search the Codebase
                </h3>
              </div>
              {askResult && (
                <button
                  type="button"
                  onClick={() => setAskResult(null)}
                  className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
                >
                  Clear results
                </button>
              )}
            </div>

            <form onSubmit={(e) => void handleAskCodebase(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Search files, symbols, or docs by keyword (e.g. 'jwt', 'webhook', 'prisma')..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" disabled={asking || !question.trim()}>
                {asking ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Search
              </Button>
            </form>

            {askResult && (
              <div className="space-y-3 border-t border-border/70 pt-3">
                {askResult.sources.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No matching indexed files found for that keyword. Click Sync above to refresh the repository index.
                  </p>
                ) : (
                  <HairlineList>
                    {askResult.sources.map((src) => (
                      <div key={src.id} className="space-y-1.5 px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {src.chunkType}
                            </Badge>
                            <span className="font-mono font-semibold text-foreground">
                              {src.filePath}:{src.startLine}-{src.endLine}
                            </span>
                            {src.symbolName && (
                              <span className="font-mono text-[11px] text-brand-text">
                                ({src.symbolName})
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {Math.round(src.score * 100)}% match
                          </span>
                        </div>
                        {(src.relatedDocs.length > 0 || src.relatedTests.length > 0) && (
                          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                            {src.relatedDocs.length > 0 && (
                              <span>Docs: {src.relatedDocs.join(", ")}</span>
                            )}
                            {src.relatedTests.length > 0 && (
                              <span>Tests: {src.relatedTests.join(", ")}</span>
                            )}
                          </div>
                        )}
                        <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded bg-muted/40 p-2 font-mono text-[11px] text-foreground/90">
                          {src.content.slice(0, 380)}
                        </pre>
                      </div>
                    ))}
                  </HairlineList>
                )}

                {askResult.traceChain.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">
                      Related File Links
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {askResult.traceChain.map((edge) => (
                        <span
                          key={edge}
                          className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                        >
                          {edge}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Pull Requests
                </h4>
                <button
                  type="button"
                  onClick={() => setActiveTab("prs")}
                  className="cursor-pointer text-xs text-brand-text hover:underline"
                >
                  View all →
                </button>
              </div>
              {data.pullRequests.length === 0 ? (
                <EmptySection
                  icon={GitPullRequest}
                  title="No PRs synced"
                  description="Sync this repository to pull recent PRs and run analysis."
                />
              ) : (
                <HairlineList>
                  {data.pullRequests.slice(0, 5).map((pr) => (
                    <div key={pr.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium">#{pr.prNumber} {pr.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {pr.sourceBranch} → {pr.targetBranch}
                          {pr.riskLevel ? ` · ${pr.riskLevel} risk` : ""}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                        {pr.state}
                      </Badge>
                    </div>
                  ))}
                </HairlineList>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Commits
                </h4>
                <button
                  type="button"
                  onClick={() => setActiveTab("git")}
                  className="cursor-pointer text-xs text-brand-text hover:underline"
                >
                  View all →
                </button>
              </div>
              {data.commits.length === 0 ? (
                <EmptySection
                  icon={GitCommitHorizontal}
                  title="No commits indexed yet"
                  description="Click Sync above to fetch commit history."
                />
              ) : (
                <HairlineList>
                  {data.commits.slice(0, 5).map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.message.split("\n")[0]}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {c.author ?? "Unknown"} {c.committedAt ? `· ${formatRelativeTime(c.committedAt)}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {c.sha.slice(0, 7)}
                      </span>
                    </div>
                  ))}
                </HairlineList>
              )}
            </div>
          </div>
        </TabsContent>

        {/* 2. CODE EXPLORER (READ-ONLY) */}
        <TabsContent value="code" className="space-y-5">
          {data.files.length === 0 ? (
            <EmptySection
              icon={Code2}
              title="No files indexed yet"
              description="Click Sync above to build the folder tree and code outline."
            />
          ) : (
            <RepoFileTreeViewer
              repositoryId={data.repository.id}
              files={data.files}
              onError={(msg) => setFeedback({ type: "error", message: msg })}
            />
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-muted-foreground" />
                <h4 className="text-xs font-semibold text-foreground">
                  Extracted Code Items &amp; API Endpoints
                </h4>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={symbolFilter === "KEY" ? "default" : "outline"}
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => setSymbolFilter("KEY")}
                >
                  Endpoints &amp; Models
                </Button>
                <Button
                  size="sm"
                  variant={symbolFilter === "ALL" ? "default" : "outline"}
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => setSymbolFilter("ALL")}
                >
                  All Code Items
                </Button>
              </div>
            </div>

            {(() => {
              const items = data.symbols.filter((s) =>
                symbolFilter === "KEY" ? s.kind === "ROUTE" || s.kind === "MODEL" : true,
              );
              return items.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                  {data.symbols.length === 0
                    ? "No extracted code items yet. Click Sync above to scan files, code items, and tests."
                    : "No matching code items under this filter."}
                </p>
              ) : (
                <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
                  {items.map((sym) => (
                    <div key={sym.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0 truncate">
                        <Badge variant="outline" className="mr-2 font-mono text-[10px]">
                          {sym.routeMethod ? `${sym.routeMethod} ${sym.routePath}` : sym.kind}
                        </Badge>
                        <span className="font-mono font-medium">{sym.name}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {sym.filePath}:{sym.startLine}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </TabsContent>

        {/* 3. DOCUMENTATION (EDIT VIA PR) */}
        <TabsContent value="docs" className="space-y-5">

          {editingDocPath && (
            <form
              onSubmit={(e) => void handleSubmitDocPr(e)}
              className="space-y-3 rounded-[10px] border border-border bg-card p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div>
                  <p className="font-mono text-sm font-semibold text-foreground">
                    Edit Documentation: {editingDocPath}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Changes never overwrite {data.repository.defaultBranch} directly — EngOps creates a docs branch and opens a Pull Request.
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {(["edit", "diff"] as const).map((v) => (
                    <Button
                      key={v}
                      type="button"
                      size="sm"
                      variant={docEditorView === v ? "default" : "outline"}
                      className="h-7 px-2.5 text-[11px] capitalize"
                      onClick={() => setDocEditorView(v)}
                    >
                      {v}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setEditingDocPath(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>

              {docEditorView === "edit" && (
                <MarkdownEditor
                  value={docDraftContent}
                  onChange={setDocDraftContent}
                  required
                />
              )}

              {docEditorView === "diff" && (
                <div className="max-h-80 overflow-y-auto rounded-md border border-border bg-background p-3 font-mono text-[11px]">
                  {diffLines.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.type === "add"
                          ? "bg-status-success/15 text-status-success"
                          : line.type === "del"
                            ? "bg-destructive/15 text-destructive"
                            : "text-muted-foreground"
                      }
                    >
                      {line.type === "add" ? "+ " : line.type === "del" ? "- " : "  "}
                      {line.text}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">PR / Change Title</Label>
                  <Input
                    value={docPrTitle}
                    onChange={(e) => setDocPrTitle(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Commit Summary</Label>
                  <Input
                    value={docPrSummary}
                    onChange={(e) => setDocPrSummary(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="submit" size="sm" disabled={submittingDocPr || !docDraftContent.trim()}>
                  {submittingDocPr && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Create Docs Branch &amp; Open GitHub PR
                </Button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                Repository Markdown Files ({data.docFiles.length})
              </span>
              {canManageIntegrations && (
                <div className="flex flex-wrap items-center gap-2">
                  {selectedDocPaths.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={handleImportSelectedDocs}
                    >
                      Import Selected ({selectedDocPaths.length})
                    </Button>
                  )}
                  {data.docFiles.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={handleImportAllDocs}
                    >
                      Import All Docs ({data.docFiles.length})
                    </Button>
                  )}
                </div>
              )}
            </div>

            {data.docFiles.length === 0 ? (
              <EmptySection
                icon={BookOpen}
                title="No Markdown files found"
                description="Add README or docs/*.md files to this repository."
              />
            ) : (
              <HairlineList>
                {data.docFiles.map((doc) => {
                  const checked = selectedDocPaths.includes(doc.path);
                  const linkedHubDoc = data.hubDocuments.find((h) => h.filePath === doc.path);
                  return (
                    <div key={doc.path} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        {canManageIntegrations && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedDocPaths((prev) =>
                                checked ? prev.filter((p) => p !== doc.path) : [...prev, doc.path],
                              )
                            }
                          />
                        )}
                        <FileText className="h-3.5 w-3.5 shrink-0 text-brand-text" />
                        <span className="truncate font-mono">{doc.path}</span>
                        {linkedHubDoc && (
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            v{linkedHubDoc.version}
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-1.5">
                        {linkedHubDoc && linkedHubDoc.version > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant={historyDoc?.id === linkedHubDoc.id ? "default" : "outline"}
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => {
                              setPreviewDoc(null);
                              setHistoryDoc((prev) =>
                                prev?.id === linkedHubDoc.id
                                  ? null
                                  : {
                                      id: linkedHubDoc.id,
                                      version: linkedHubDoc.version,
                                      filePath: doc.path,
                                    },
                              );
                            }}
                          >
                            <History className="mr-1 h-3 w-3" />
                            Versions
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => void handlePreviewDoc(doc.path)}
                        >
                          Preview
                        </Button>
                        {canEditDocs && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            disabled={loadingDocEdit}
                            onClick={() => void handleOpenDocEditor(doc.path)}
                          >
                            <Pencil className="mr-1 h-3 w-3" />
                            Edit &amp; Propose PR
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </HairlineList>
            )}

            {historyDoc && (
              <DocVersionHistoryPanel
                key={historyDoc.id}
                documentId={historyDoc.id}
                projectId={projectId}
                currentVersion={historyDoc.version}
                canEdit={canEditDocs}
                onRestored={(nextVersion, restoredContent) => {
                  setFeedback({
                    type: "success",
                    message: `Restored ${historyDoc.filePath} in Hub to v${nextVersion}.`,
                  });
                  setHistoryDoc(null);
                  setPreviewDoc({ path: historyDoc.filePath, content: restoredContent });
                }}
                onError={(msg) => setFeedback({ type: "error", message: msg })}
                onClose={() => setHistoryDoc(null)}
              />
            )}

            {previewDoc && (
              <MarkdownDocPreviewBox
                path={previewDoc.path}
                content={previewDoc.content}
                onClose={() => setPreviewDoc(null)}
              />
            )}
          </div>
        </TabsContent>

        {/* 4. PULL REQUESTS & PR ANALYSIS */}
        <TabsContent value="prs" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Automatic PR change impact analysis, affected modules, existing test coverage, and recommended test suites.
            </p>
            <div className="flex items-center gap-1">
              {(["ALL", "open", "merged", "closed"] as const).map((st) => (
                <Button
                  key={st}
                  size="sm"
                  variant={prFilter === st ? "default" : "outline"}
                  className="h-7 px-2.5 text-[11px] uppercase"
                  onClick={() => setPrFilter(st)}
                >
                  {st}
                </Button>
              ))}
            </div>
          </div>

          {filteredPrs.length === 0 ? (
            <EmptySection
              icon={GitPullRequest}
              title="No matching pull requests"
              description="Adjust the status filter or sync the repository."
            />
          ) : (
            <div className="space-y-3">
              {filteredPrs.map((pr) => (
                <div key={pr.id} className="space-y-3 rounded-[10px] border border-border bg-card p-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={pr.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-foreground hover:underline"
                        >
                          #{pr.prNumber} — {pr.title}
                        </a>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {pr.state}
                        </Badge>
                        {pr.riskLevel && (
                          <Badge
                            variant="outline"
                            className={
                              pr.riskLevel === "HIGH"
                                ? "border-destructive/40 bg-destructive/10 text-[10px] text-destructive"
                                : pr.riskLevel === "MEDIUM"
                                  ? "border-status-warning/40 bg-status-warning/10 text-[10px] text-status-warning"
                                  : "border-status-success/40 bg-status-success/10 text-[10px] text-status-success"
                            }
                          >
                            {pr.riskLevel} risk
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {pr.author ? `@${pr.author} · ` : ""}
                        {pr.sourceBranch} → {pr.targetBranch}
                        {(pr.changedFilesCount ?? 0) > 0
                          ? ` · ${pr.changedFilesCount} changed file(s)`
                          : ""}
                      </p>
                    </div>
                    {canManageIntegrations && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={analyzingPrNum === pr.prNumber}
                        onClick={() => void handleAnalyzePr(pr.prNumber)}
                      >
                        {analyzingPrNum === pr.prNumber ? (
                          <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="mr-1.5 h-3 w-3" />
                        )}
                        {pr.analyzedAt ? "Re-analyze PR" : "Analyze PR"}
                      </Button>
                    )}
                  </div>

                  {pr.analysisSummary && (
                    <div className="space-y-2.5 rounded-md border border-border/70 bg-muted/20 p-3">
                      <p className="leading-relaxed text-foreground">{pr.analysisSummary}</p>

                      <div className="grid gap-3 md:grid-cols-2">
                        {pr.affectedModules && pr.affectedModules.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-muted-foreground">Affected Modules &amp; APIs</p>
                            <div className="flex flex-wrap gap-1">
                              {pr.affectedModules.map((mod) => (
                                <Badge key={mod} variant="secondary" className="font-mono text-[10px]">
                                  {mod}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                        {pr.recommendedTests && pr.recommendedTests.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-muted-foreground">Recommended Tests</p>
                            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-foreground">
                              {pr.recommendedTests.map((rec) => (
                                <li key={rec}>{rec}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {((pr.existingTests?.length ?? 0) > 0 || (pr.relatedDocs?.length ?? 0) > 0) && (
                        <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                          {pr.existingTests && pr.existingTests.length > 0 && (
                            <span>Existing tests: {pr.existingTests.join(", ")}</span>
                          )}
                          {pr.relatedDocs && pr.relatedDocs.length > 0 && (
                            <span>Related docs: {pr.relatedDocs.join(", ")}</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {pr.changedFiles && pr.changedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {pr.changedFiles.slice(0, 10).map((f) => (
                        <span key={f} className="rounded bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {f}
                        </span>
                      ))}
                      {pr.changedFiles.length > 10 && (
                        <span className="text-[10px] text-muted-foreground">
                          +{pr.changedFiles.length - 10} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {hasMoreRemotePrs && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingMorePrs}
                    onClick={() => void handleLoadMorePrs()}
                    className="h-8 text-xs"
                  >
                    {loadingMorePrs && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Load more PRs
                  </Button>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* 5. COMMITS & BRANCHES */}
        <TabsContent value="git" className="space-y-5 text-xs">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-foreground">
                Commits ({displayedCommits.length})
              </h4>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">Branch:</span>
                <Select
                  value={commitBranch}
                  onValueChange={(val) => void handleCommitBranchChange(val)}
                >
                  <SelectTrigger className="h-7 w-44 text-[11px] [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(data.branches.length > 0
                      ? data.branches.map((b) => b.name)
                      : [data.repository.defaultBranch]
                    ).map((branchName) => (
                      <SelectItem key={branchName} value={branchName}>
                        {branchName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {displayedCommits.length === 0 ? (
              <EmptySection
                icon={GitCommitHorizontal}
                title="No commits synced yet"
                description="Click Sync above or select a branch to fetch commit history."
              />
            ) : (
              <>
                <div className="max-h-96 divide-y divide-border/70 overflow-y-auto rounded-[10px] border border-border bg-card">
                  {displayedCommits.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <a href={c.htmlUrl} target="_blank" rel="noreferrer" className="block truncate font-medium hover:underline">
                          {c.message.split("\n")[0]}
                        </a>
                        <p className="text-[11px] text-muted-foreground">
                          {c.author ?? "Unknown"} {c.branch ? `on ${c.branch}` : ""} {c.committedAt ? `· ${formatRelativeTime(c.committedAt)}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{c.sha.slice(0, 7)}</span>
                    </div>
                  ))}
                </div>
                {(commitPage > 1 || hasMoreCommits) && (
                  <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                    <span>Page {commitPage}</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingCommits || commitPage <= 1}
                        onClick={() => void handleCommitPageChange(commitPage - 1)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingCommits || !hasMoreCommits}
                        onClick={() => void handleCommitPageChange(commitPage + 1)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        {loadingCommits && (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        )}
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold text-foreground">
                  Branches ({data.branches.length})
                </h4>
                {data.branches.length > 5 && (
                  <div className="relative w-44">
                    <Search className="pointer-events-none absolute left-2 top-1.5 h-3 w-3 text-muted-foreground" />
                    <Input
                      value={branchSearch}
                      onChange={(e) => setBranchSearch(e.target.value)}
                      placeholder="Filter branches..."
                      className="h-6.5 pl-6 text-[11px]"
                    />
                  </div>
                )}
              </div>
              {filteredBranches.length === 0 ? (
                <EmptySection
                  icon={GitBranch}
                  title={data.branches.length === 0 ? "No branches synced" : "No matching branches"}
                  description={
                    data.branches.length === 0
                      ? "Click Sync above to fetch repository branches."
                      : "Try a different branch name filter."
                  }
                />
              ) : (
                <div className="max-h-72 divide-y divide-border/70 overflow-y-auto rounded-[10px] border border-border bg-card">
                  {filteredBranches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-mono font-medium text-foreground">{b.name}</span>
                        {b.isDefault && (
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            default
                          </span>
                        )}
                        {b.isProtected && (
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            protected
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {b.commitSha.slice(0, 7)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex h-6.5 items-center justify-between gap-2">
                <h4 className="font-semibold text-foreground">
                  Tags ({data.tags.length})
                </h4>
              </div>
              {data.tags.length === 0 ? (
                <EmptySection
                  icon={Tag}
                  title="No tags synced"
                  description="Git tags from this repository will appear here when created."
                />
              ) : (
                <div className="max-h-72 divide-y divide-border/70 overflow-y-auto rounded-[10px] border border-border bg-card">
                  {data.tags.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <Tag className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-mono text-foreground">{t.name}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {t.commitSha.slice(0, 7)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-foreground">GitHub Issues ({data.issues.length})</h4>
            {data.issues.length === 0 ? (
              <EmptySection
                icon={GitBranch}
                title="No GitHub issues synced"
                description="Issues from this repository will appear here when present."
              />
            ) : (
              <HairlineList>
                {data.issues.map((iss) => (
                  <div key={iss.id} className="flex items-center justify-between gap-2 px-3.5 py-2">
                    <a href={iss.htmlUrl} target="_blank" rel="noreferrer" className="min-w-0 truncate font-medium hover:underline">
                      #{iss.issueNumber} {iss.title}
                    </a>
                    <Badge variant="outline" className="shrink-0 text-[10px] uppercase">{iss.state}</Badge>
                  </div>
                ))}
              </HairlineList>
            )}
          </div>
        </TabsContent>

        {/* 6. TESTING DISCOVERY & EXECUTION */}
        <TabsContent value="testing" className="space-y-5 text-xs">
          {(() => {
            const latestRun = data.workflowRuns[0] ?? null;
            const latestOutcome = latestRun
              ? (latestRun.conclusion ?? latestRun.status).toLowerCase()
              : null;
            return (
              <div className="space-y-5">
                <div className="grid gap-3 rounded-[10px] border border-border bg-card p-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Discovered Tests</p>
                    <p className="font-mono text-base font-semibold text-foreground">
                      {data.discoveredTests?.length ?? 0}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {data.testFiles.length} test files indexed
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Frameworks &amp; Stack</p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {data.testProfile && data.testProfile.frameworks.length > 0 ? (
                        data.testProfile.frameworks.map((fw) => (
                          <Badge key={fw} variant="secondary" className="text-[10px]">
                            {fw}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-muted-foreground">None detected</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {data.testProfile?.packageManager ?? "npm"}
                      {data.testProfile?.requiredServices.length
                        ? ` · ${data.testProfile.requiredServices.join(", ")}`
                        : ""}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Latest Actions Result</p>
                    {latestRun ? (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={latestRun.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate font-medium text-foreground hover:underline"
                          >
                            {latestRun.name} {latestRun.runNumber ? `#${latestRun.runNumber}` : ""}
                          </a>
                          <Badge
                            variant="outline"
                            className={
                              latestOutcome === "success"
                                ? "border-status-success/30 bg-status-success/10 text-[10px] uppercase text-status-success"
                                : latestOutcome === "failure" || latestOutcome === "cancelled"
                                  ? "border-destructive/30 bg-destructive/10 text-[10px] uppercase text-destructive"
                                  : "text-[10px] uppercase"
                            }
                          >
                            {latestRun.conclusion ?? latestRun.status}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {latestRun.branch ?? data.repository.defaultBranch}
                          {latestRun.startedAt ? ` · ${formatRelativeTime(latestRun.startedAt)}` : ""}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("workflows");
                            void handleViewRunResults(latestRun.githubRunId);
                          }}
                          className="cursor-pointer text-[11px] font-medium text-brand-text hover:underline"
                        >
                          View test results →
                        </button>
                      </>
                    ) : (
                      <p className="text-muted-foreground">No workflow runs synced yet</p>
                    )}
                  </div>
                </div>

                {!data.testProfile && data.testFiles.length === 0 && (
                  <EmptySection
                    icon={FlaskConical}
                    title="No test profile discovered yet"
                    description="Click Sync above to inspect package.json scripts, test frameworks, configs, and test files."
                  />
                )}

                {data.discoveredTests && data.discoveredTests.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-semibold text-foreground">
                        Discovered Automated Tests ({data.discoveredTests.length})
                      </h4>
                      <div className="flex items-center gap-3">
                        {canManageIntegrations && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await detectRepositoryTestsAction(data.repository.id);
                                if (!res.ok) {
                                  setFeedback({ type: "error", message: res.error });
                                } else {
                                  setFeedback({
                                    type: "success",
                                    message: `Detected ${res.discoveredCount} test(s) across ${res.testFilesCount} file(s).`,
                                  });
                                  router.refresh();
                                }
                              })
                            }
                          >
                            {isPending ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-1 h-3 w-3" />
                            )}
                            Detect Tests
                          </Button>
                        )}
                        <Link
                          href={`/qa?projectId=${projectId}&repositoryId=${data.repository.id}&tab=discovered`}
                          className="text-[11px] font-medium text-brand-text hover:underline"
                        >
                          Open in QA Workspace →
                        </Link>
                      </div>
                    </div>
                    <DiscoveredTestsTree tests={data.discoveredTests} />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed border-border bg-card/60 px-4 py-3">
                    <div>
                      <p className="font-medium text-foreground">No individual tests indexed yet</p>
                      <p className="text-[11px] text-muted-foreground">
                        Scan {data.repository.fullName} ({data.repository.defaultBranch}) to detect unit, integration, API, and E2E tests.
                      </p>
                    </div>
                    {canManageIntegrations && (
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await detectRepositoryTestsAction(data.repository.id);
                            if (!res.ok) {
                              setFeedback({ type: "error", message: res.error });
                            } else {
                              setFeedback({
                                type: "success",
                                message: `Detected ${res.discoveredCount} test(s) across ${res.testFilesCount} file(s).`,
                              });
                              router.refresh();
                            }
                          })
                        }
                      >
                        {isPending ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Detect Tests
                      </Button>
                    )}
                  </div>
                )}

                {data.testProfile?.scriptsJson && Object.keys(data.testProfile.scriptsJson).length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="font-semibold text-foreground">Discovered Scripts (package.json)</h4>
                    <HairlineList>
                      {Object.entries(data.testProfile.scriptsJson).map(([name, cmd]) => (
                        <div key={name} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 font-mono text-[11px]">
                          <span className="font-semibold text-foreground">{name}</span>
                          <span className="truncate text-muted-foreground">{cmd}</span>
                        </div>
                      ))}
                    </HairlineList>
                  </div>
                )}

                {data.testFiles.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="font-semibold text-foreground">
                      Repository Test Files ({data.testFiles.length})
                    </h4>
                    <HairlineList>
                      {data.testFiles.slice(0, 25).map((tf) => (
                        <div key={tf.id} className="flex items-center justify-between gap-2 px-3.5 py-2 font-mono text-[11px]">
                          <span className="truncate text-foreground">{tf.path}</span>
                          <span className="shrink-0 text-muted-foreground">
                            {tf.extension || tf.fileType}
                            {tf.lastCommitSha ? ` · ${tf.lastCommitSha.slice(0, 7)}` : ""}
                          </span>
                        </div>
                      ))}
                    </HairlineList>
                  </div>
                )}

                {data.testMappings.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="flex items-center gap-1.5 font-semibold text-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                      Test-to-Source Coverage Map
                    </h4>
                    <HairlineList>
                      {data.testMappings.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 px-3.5 py-2 font-mono text-[11px]">
                          <span className="truncate text-foreground">{m.testFile}</span>
                          <span className="shrink-0 text-muted-foreground">→ {m.targetFile ?? "unmapped"}</span>
                        </div>
                      ))}
                    </HairlineList>
                  </div>
                )}

                {data.workflows.some((w) => w.supportsDispatch) && canManageIntegrations && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-foreground">Execute Tests via GitHub Actions</h4>
                    <HairlineList>
                      {data.workflows
                        .filter((w) => w.supportsDispatch)
                        .map((wf) => (
                          <div key={wf.id} className="flex items-center justify-between px-3.5 py-2.5">
                            <div>
                              <p className="font-medium">{wf.name}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">{wf.path}</p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setActiveTab("workflows");
                                setDispatchWf(wf);
                              }}
                            >
                              <Play className="mr-1 h-3 w-3" />
                              Run via CI
                            </Button>
                          </div>
                        ))}
                    </HairlineList>
                  </div>
                )}
              </div>
            );
          })()}
        </TabsContent>

        {/* 7. WORKFLOWS & CI/CD */}
        <TabsContent value="workflows" className="space-y-4 text-xs">
          {data.workflows.length === 0 ? (
            <EmptySection
              icon={Play}
              title="No GitHub Actions workflows found"
              description="Add .github/workflows/*.yml files to enable CI runs and test dispatch."
            />
          ) : (
            <HairlineList>
              {data.workflows.map((wf) => (
                <div key={wf.id} className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <p className="font-medium">{wf.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{wf.path}</p>
                  </div>
                  {canManageIntegrations && wf.supportsDispatch && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDispatchWf(wf);
                        const init: Record<string, string> = {};
                        for (const inp of wf.inputs) if (inp.default) init[inp.name] = inp.default;
                        setDispatchInputs(init);
                      }}
                    >
                      <Play className="mr-1 h-3 w-3" />
                      Dispatch
                    </Button>
                  )}
                </div>
              ))}
            </HairlineList>
          )}

          {canManageIntegrations && dispatchWf && (
            <div className="space-y-3 rounded-md border border-border bg-muted/20 p-4">
              <p className="font-semibold">Run {dispatchWf.name}</p>
              <div className="space-y-1">
                <Label className="text-xs">Branch / Ref</Label>
                <Select value={dispatchBranch} onValueChange={setDispatchBranch}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(data.remoteBranches.length > 0 ? data.remoteBranches : [data.repository.defaultBranch]).map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {dispatchWf.inputs.map((inp) => (
                <div key={inp.name} className="space-y-1">
                  <Label className="text-xs">{inp.name}</Label>
                  <Input
                    value={dispatchInputs[inp.name] ?? ""}
                    onChange={(e) => setDispatchInputs((prev) => ({ ...prev, [inp.name]: e.target.value }))}
                    placeholder={inp.description ?? ""}
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setDispatchWf(null)}>Cancel</Button>
                <Button size="sm" disabled={isPending} onClick={handleDispatchWorkflow}>Trigger Workflow</Button>
              </div>
            </div>
          )}

          {displayedRuns.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold text-foreground">
                  Recent Runs ({displayedRuns.length})
                </h4>
                {(runsPage > 1 || hasMoreRuns) && (
                  <span className="text-[11px] text-muted-foreground">
                    Page {runsPage}
                  </span>
                )}
              </div>
              <div className="max-h-96 divide-y divide-border/70 overflow-y-auto rounded-[10px] border border-border bg-card">
                {displayedRuns.map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <a href={run.htmlUrl} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                        {run.name} {run.runNumber ? `#${run.runNumber}` : ""}
                      </a>
                      <p className="text-[11px] text-muted-foreground">
                        {run.branch ?? "branch"} · {run.conclusion ?? run.status}
                        {run.startedAt ? ` · ${formatRelativeTime(run.startedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        size="sm"
                        variant={selectedRunResults?.githubRunId === run.githubRunId ? "default" : "outline"}
                        disabled={loadingRunId === run.githubRunId}
                        onClick={() => void handleViewRunResults(run.githubRunId)}
                      >
                        {loadingRunId === run.githubRunId ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <FlaskConical className="mr-1 h-3 w-3" />
                        )}
                        Results
                      </Button>
                      {canManageIntegrations && (
                        <Button size="sm" variant="ghost" disabled={isPending} onClick={() => handleRerun(run.githubRunId, false)}>
                          <RotateCcw className="mr-1 h-3 w-3" />
                          Re-run
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {(runsPage > 1 || hasMoreRuns) && (
                <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                  <span>Page {runsPage}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loadingRuns || runsPage <= 1}
                      onClick={() => void handleWorkflowRunsPageChange(runsPage - 1)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loadingRuns || !hasMoreRuns}
                      onClick={() => void handleWorkflowRunsPageChange(runsPage + 1)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {loadingRuns && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                      Next
                    </Button>
                  </div>
                </div>
              )}

              {selectedRunResults && (
                <CiRunResultsPanel
                  run={selectedRunResults}
                  canSync={canManageIntegrations}
                  canCreateIssue={canManageIntegrations}
                  syncing={syncingRunResults}
                  onSync={() =>
                    selectedRunResults.githubRunId &&
                    void handleSyncRunResults(selectedRunResults.githubRunId)
                  }
                  onCreateIssue={(resultId, target) => {
                    startTransition(async () => {
                      const res = await createIssueFromCiResultAction(resultId, target);
                      if (!res.ok) {
                        setFeedback({ type: "error", message: res.error });
                      } else {
                        setFeedback({
                          type: "success",
                          message: `Created ${res.result.externalIssueLabel ?? "issue"} cleanly.`,
                        });
                        if (selectedRunResults.githubRunId) {
                          void handleViewRunResults(selectedRunResults.githubRunId);
                        }
                      }
                    });
                  }}
                  onClose={() => setSelectedRunResults(null)}
                />
              )}
            </div>
          )}
        </TabsContent>

        {/* 8. RELEASES (IN-WORKSPACE) */}
        <TabsContent value="releases" className="space-y-5 text-xs">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-foreground">
                Synced Releases ({data.releases?.length ?? 0})
              </h4>
              <Link
                href={`/releases?projectId=${projectId}`}
                className="text-[11px] font-medium text-brand-text hover:underline"
              >
                Manage All Releases →
              </Link>
            </div>
            {!data.releases || data.releases.length === 0 ? (
              <EmptySection
                icon={Rocket}
                title="No synced releases yet"
                description="Click Sync above to import published GitHub releases, or create a release on the Releases page."
              />
            ) : (
              <HairlineList>
                {data.releases.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/releases/${rel.id}`}
                          className="font-semibold text-foreground hover:underline"
                        >
                          {rel.name}
                        </Link>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          v{rel.version}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {rel.environment}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {rel.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {rel.targetTag ? `Tag ${rel.targetTag}` : rel.sourceBranch ?? "main"}
                        {rel.publishedAt
                          ? ` · published ${formatRelativeTime(rel.publishedAt)}`
                          : ` · created ${formatRelativeTime(rel.createdAt)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" asChild>
                        <Link href={`/releases/${rel.id}`}>View Notes</Link>
                      </Button>
                      {rel.deploymentUrl && (
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" asChild>
                          <a href={rel.deploymentUrl} target="_blank" rel="noreferrer" title="Open on GitHub">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </HairlineList>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-foreground">Live GitHub Releases</h4>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loadingGhReleases}
                onClick={() => void handleFetchRepoReleases(1, false)}
                className="h-7 px-2.5 text-[11px]"
              >
                {loadingGhReleases ? (
                  <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3 w-3" />
                )}
                {ghReleases === null ? "Fetch from GitHub" : "Refresh"}
              </Button>
            </div>
            {ghReleases === null ? (
              <p className="rounded-md border border-dashed border-border px-3.5 py-3 text-xs text-muted-foreground">
                Fetch published GitHub releases &amp; tag changelogs directly inside this workspace.
              </p>
            ) : ghReleases.length === 0 ? (
              <EmptySection
                icon={Rocket}
                title="No GitHub releases found"
                description="This repository has no published GitHub releases yet."
              />
            ) : (
              <>
                <HairlineList>
                  {ghReleases.map((rel) => (
                    <div key={rel.id} className="space-y-1.5 px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={rel.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-foreground hover:underline"
                          >
                            {rel.name}
                          </a>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {rel.tagName}
                          </Badge>
                          {rel.prerelease && (
                            <Badge variant="outline" className="text-[10px]">
                              prerelease
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {rel.author} · {formatRelativeTime(rel.publishedAt)}
                        </span>
                      </div>
                      {rel.body && (
                        <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded border border-border/60 bg-muted/20 p-2.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                          {rel.body}
                        </pre>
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
                      onClick={() => void handleFetchRepoReleases(ghReleasesPage + 1, true)}
                      className="h-7 text-[11px]"
                    >
                      {loadingGhReleases && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                      Load more releases
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </TabsContent>

        {/* 8. DEPENDENCIES */}
        <TabsContent value="dependencies" className="space-y-5 text-xs">
          {data.dependencies.topHubs.length > 0 && (
            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 font-semibold text-foreground">
                <Network className="h-3.5 w-3.5 text-muted-foreground" />
                Core Modules (Most Imported Files)
              </h4>
              <HairlineList>
                {data.dependencies.topHubs.map((hub) => (
                  <div key={hub.path} className="flex items-center justify-between px-3.5 py-2">
                    <span className="truncate font-mono text-foreground">{hub.path}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {hub.dependentsCount} dependent file(s)
                    </Badge>
                  </div>
                ))}
              </HairlineList>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-foreground">
                Internal File Dependency Edges ({filteredDeps.length})
              </h4>
              <Input
                value={depQuery}
                onChange={(e) => setDepQuery(e.target.value)}
                placeholder="Filter dependency path..."
                className="h-8 w-64 font-mono text-xs"
              />
            </div>
            {filteredDeps.length === 0 ? (
              <EmptySection
                icon={Network}
                title="No internal dependencies matched"
                description="Index the repository or clear the path filter."
              />
            ) : (
              <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {filteredDeps.slice(0, 100).map((edge) => (
                  <div key={edge.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 font-mono text-[11px]">
                    <span className="truncate text-foreground">{edge.sourcePath}</span>
                    <span className="truncate text-muted-foreground">→ {edge.targetPath}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {Object.keys(data.dependencies.externalPackages.dependencies ?? {}).length > 0 && (
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">External Dependencies (package.json)</h4>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(data.dependencies.externalPackages.dependencies ?? {}).map(([pkg, ver]) => (
                  <Badge key={pkg} variant="outline" className="font-mono text-[10px]">
                    {pkg}@{ver}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* 9. CONFIGURATION */}
        <TabsContent value="config" className="space-y-4 text-xs">
          <div className="space-y-4 rounded-[10px] border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-muted-foreground" />
              <h4 className="text-sm font-semibold text-foreground">Repository Sync &amp; Guardrails</h4>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">GitHub Push Auto-Sync</Label>
              <p className="text-[11px] text-muted-foreground">
                Keeps files, PR analyses, commits, and documentation updated automatically when code is pushed to GitHub (works from deployed environments, not localhost).
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canManageIntegrations || registeringWebhook}
                  onClick={() => void handleRegisterWebhook()}
                >
                  {registeringWebhook ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Webhook className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {data.repository.githubWebhookId ? "Refresh Auto-Sync" : "Enable Auto-Sync"}
                </Button>
                <Badge variant="outline" className="text-[10px]">
                  {data.repository.githubWebhookId ? "Active" : "Not configured"}
                </Badge>
              </div>
            </div>

            <div className="rounded-md border border-border/70 bg-muted/20 p-3 text-[11px] text-muted-foreground">
              <p className="font-semibold text-foreground">Safety Policy</p>
              <p className="mt-1">
                • Source code editing &amp; direct pushes to default branches are permanently disabled.
              </p>
              <p>• Markdown documentation edits always go through a dedicated docs branch and GitHub Pull Request.</p>
              <p>• PR merging and production deployments are never performed automatically.</p>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
