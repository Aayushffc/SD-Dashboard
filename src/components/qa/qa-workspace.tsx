"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, FlaskConical, Info, Loader2, Play, RefreshCw, ScanSearch, Sparkles } from "lucide-react";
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
import { MetricStrip } from "@/components/shared/metric-strip";
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { WorkspaceScopeBar } from "@/components/shared/workspace-scope-bar";
import { DiscoveredTestsTree } from "@/components/qa/discovered-tests-tree";
import { CiRunResultsPanel } from "@/components/qa/ci-run-results-panel";
import { qaStatusBadgeClass, qaStatusDotClass } from "@/components/qa/qa-status-styles";
import {
  createIssueFromCiResultAction,
  detectRepositoryTestsAction,
  generateAiTestPlanAction,
  ingestGithubCiRunResultsAction,
  syncCiQaRunAction,
  syncRepositoryCiRunsAction,
  triggerCiQaRunAction,
} from "@/lib/actions/qa";
import { formatRelativeTime } from "@/lib/constants";
import type {
  AiTestGapSuggestion,
  QaWorkspaceResponse,
} from "@/lib/services/qa";

const VALID_TABS = new Set(["runs", "discovered", "ai-plan"]);

export function QaWorkspace({
  data,
  canWriteQa,
  initialProjectId,
  initialRepoId,
  initialTab,
}: {
  data: QaWorkspaceResponse;
  canWriteQa: boolean;
  initialProjectId?: string;
  initialRepoId?: string;
  initialTab?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeTab, setActiveTab] = useState(() =>
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "runs",
  );

  // Project-first hierarchy
  const defaultProjectId =
    (initialProjectId && data.projects.some((p) => p.id === initialProjectId)
      ? initialProjectId
      : data.projects[0]?.id) ?? "";
  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId);

  const activeProject = useMemo(
    () => data.projects.find((p) => p.id === selectedProjectId) ?? data.projects[0] ?? null,
    [data.projects, selectedProjectId],
  );
  const projectRepos = useMemo(
    () => activeProject?.repositories ?? [],
    [activeProject],
  );

  const defaultRepoId =
    (initialRepoId && projectRepos.some((r) => r.id === initialRepoId)
      ? initialRepoId
      : projectRepos[0]?.id) ?? "";
  const [selectedRepoId, setSelectedRepoId] = useState(defaultRepoId);
  const activeRepo = useMemo(
    () => projectRepos.find((r) => r.id === selectedRepoId) ?? projectRepos[0] ?? null,
    [projectRepos, selectedRepoId],
  );

  const [ciWorkflowId, setCiWorkflowId] = useState(
    activeRepo?.testProfile?.ciWorkflows[0] ?? "",
  );
  const [ciBranch, setCiBranch] = useState(activeRepo?.defaultBranch ?? "main");

  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [creatingIssueForId, setCreatingIssueForId] = useState<string | null>(null);
  const [ingestingGhRunId, setIngestingGhRunId] = useState<string | null>(null);
  const [detectingTests, setDetectingTests] = useState(false);

  // AI Test Gap Analyzer state (scoped under activeProject)
  const [aiWorkItemId, setAiWorkItemId] = useState("NONE");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResult, setAiResult] = useState<{
    framework: string;
    discoveredCount: number;
    contextFiles: string[];
    suggestions: AiTestGapSuggestion[];
  } | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const detectedWorkflows = activeRepo?.testProfile?.ciWorkflows ?? [];
  const repoBranches = useMemo(() => {
    const list = (activeRepo?.branches ?? []).map((b) => b.name);
    if (list.length > 0) return list;
    return [activeRepo?.defaultBranch ?? "main"];
  }, [activeRepo]);

  const scopedRuns = useMemo(
    () =>
      data.runs.filter((r) => {
        if (activeProject && r.project?.id !== activeProject.id) return false;
        if (!activeRepo) return false;
        return r.repository?.id === activeRepo.id;
      }),
    [data.runs, activeProject, activeRepo],
  );

  const ingestedGhRunIds = useMemo(
    () => new Set(scopedRuns.map((r) => r.githubRunId).filter(Boolean)),
    [scopedRuns],
  );

  const unIngestedWorkflowRuns = useMemo(
    () =>
      data.recentWorkflowRuns.filter((wf) => {
        if (activeProject && wf.repository.projectId !== activeProject.id) return false;
        if (!activeRepo || wf.repositoryId !== activeRepo.id) return false;
        return !ingestedGhRunIds.has(wf.githubRunId);
      }),
    [data.recentWorkflowRuns, activeProject, activeRepo, ingestedGhRunIds],
  );

  const scopedDiscoveredTests = useMemo(
    () =>
      data.discoveredTests.filter((t) => {
        if (activeProject && t.projectId !== activeProject.id) return false;
        if (!activeRepo || t.repositoryId !== activeRepo.id) return false;
        return true;
      }),
    [data.discoveredTests, activeProject, activeRepo],
  );

  const projectMetrics = useMemo(() => {
    const totalDiscovered = scopedDiscoveredTests.length;
    const skippedCount = scopedDiscoveredTests.filter(
      (t) => t.modifier === "SKIPPED" || t.modifier === "DISABLED",
    ).length;
    const focusedCount = scopedDiscoveredTests.filter(
      (t) => t.modifier === "FOCUSED",
    ).length;
    const totalRuns = scopedRuns.length;
    const failingRuns = scopedRuns.filter((r) => r.status === "FAILED").length;
    const passedAssertions = scopedRuns.reduce((s, r) => s + r.passedCount, 0);
    const failedAssertions = scopedRuns.reduce((s, r) => s + r.failedCount, 0);
    const executedAssertions = passedAssertions + failedAssertions;
    const passRate =
      executedAssertions > 0
        ? Math.round((passedAssertions / executedAssertions) * 100)
        : totalRuns > 0
          ? Math.round((scopedRuns.filter((r) => r.status === "PASSED").length / totalRuns) * 100)
          : 0;

    return {
      totalDiscovered,
      skippedCount,
      focusedCount,
      totalRuns,
      failingRuns,
      passedAssertions,
      executedAssertions,
      passRate,
    };
  }, [scopedDiscoveredTests, scopedRuns]);

  function handleSelectProject(projectId: string) {
    setSelectedProjectId(projectId);
    const proj = data.projects.find((p) => p.id === projectId);
    const firstRepo = proj?.repositories[0];
    setSelectedRepoId(firstRepo?.id ?? "");
    setCiBranch(firstRepo?.defaultBranch ?? "main");
    setCiWorkflowId(firstRepo?.testProfile?.ciWorkflows[0] ?? "");
    setAiWorkItemId("NONE");
    setAiResult(null);
    setExpandedRunId(null);
  }

  function handleSelectRepo(repoId: string) {
    setSelectedRepoId(repoId);
    setExpandedRunId(null);
    setAiResult(null);
    const nextRepo = projectRepos.find((r) => r.id === repoId);
    if (nextRepo) {
      setCiBranch(nextRepo.defaultBranch);
      setCiWorkflowId(nextRepo.testProfile?.ciWorkflows[0] ?? "");
    } else {
      setCiBranch("main");
      setCiWorkflowId("");
    }
  }

  function handleTriggerCiRun(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject || !activeRepo || !ciWorkflowId.trim()) return;
    startTransition(async () => {
      const res = await triggerCiQaRunAction({
        projectId: activeProject.id,
        repositoryId: activeRepo.id,
        workflowId: ciWorkflowId.trim(),
        ref: ciBranch.trim() || "main",
        scopeType: "REGRESSION",
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({
        type: "success",
        message: "Dispatched CI workflow. Click Sync once GitHub finishes.",
      });
      router.refresh();
    });
  }

  function handleSyncLatestRepoCiRuns() {
    if (!activeRepo) return;
    startTransition(async () => {
      const res = await syncRepositoryCiRunsAction(activeRepo.id);
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({
        type: "success",
        message: `Synced ${res.syncedCount} recent CI run(s) for ${activeRepo.fullName}.`,
      });
      router.refresh();
    });
  }

  async function handleDetectTests(repoId?: string) {
    const targetId = repoId ?? activeRepo?.id;
    if (!targetId) return;
    setDetectingTests(true);
    try {
      const res = await detectRepositoryTestsAction(targetId);
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({
        type: "success",
        message: `Detected ${res.discoveredCount} test(s) across ${res.testFilesCount} test file(s) in ${res.fullName}.`,
      });
      setActiveTab("discovered");
      router.refresh();
    } finally {
      setDetectingTests(false);
    }
  }

  function handleGenerateAiPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    startTransition(async () => {
      const res = await generateAiTestPlanAction({
        projectId: activeProject.id,
        repositoryId: activeRepo?.id ?? null,
        azureWorkItemId: aiWorkItemId === "NONE" ? null : aiWorkItemId,
        prompt: aiPrompt.trim() || undefined,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setAiResult({
        framework: res.framework,
        discoveredCount: res.discoveredCount,
        contextFiles: res.contextFiles,
        suggestions: res.suggestions,
      });
      setToast({
        type: "success",
        message: `Generated ${res.suggestions.length} automated test recommendation(s).`,
      });
    });
  }

  function handleCreateIssueFromResult(
    resultId: string,
    target: "AZURE_DEVOPS" | "GITHUB",
  ) {
    setCreatingIssueForId(resultId);
    startTransition(async () => {
      try {
        const res = await createIssueFromCiResultAction(resultId, target);
        if (!res.ok) {
          setToast({ type: "error", message: res.error });
          return;
        }
        setToast({
          type: "success",
          message: `Created ${res.result.externalIssueLabel ?? "tracker issue"} cleanly.`,
        });
        router.refresh();
      } finally {
        setCreatingIssueForId(null);
      }
    });
  }

  async function handleCopySnippet(idx: number, code: string) {
    await navigator.clipboard.writeText(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 2000);
  }

  if (data.projects.length === 0) {
    return (
      <EmptySection
        icon={FlaskConical}
        title="No projects configured yet"
        description="Create a Project first and connect its GitHub repositories and Azure DevOps board to enable automated Testing & QA."
      />
    );
  }

  return (
    <div className="space-y-6">
      <FloatingToast toast={toast} onDismiss={() => setToast(null)} />

      {/* Clean Inline Context Bar — Project -> Repository */}
      <WorkspaceScopeBar
        projects={data.projects}
        selectedProjectId={activeProject?.id ?? ""}
        onSelectProject={handleSelectProject}
        repositories={projectRepos}
        selectedRepoId={activeRepo?.id ?? "NONE"}
        onSelectRepo={(v) => handleSelectRepo(v)}
        actions={
          canWriteQa && activeRepo ? (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={detectingTests || isPending}
                onClick={() => void handleDetectTests()}
              >
                {detectingTests ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ScanSearch className="mr-1.5 h-3.5 w-3.5" />
                )}
                Detect Tests
              </Button>
              <Button
                size="sm"
                disabled={isPending || detectingTests}
                onClick={handleSyncLatestRepoCiRuns}
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Sync CI Runs
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Focused 3-Metric Strip */}
      <MetricStrip
        items={[
          {
            label: "Discovered Tests",
            value: projectMetrics.totalDiscovered,
          },
          {
            label: "CI Pass Rate",
            value: `${projectMetrics.passRate}%`,
          },
          {
            label: "CI Runs",
            value: projectMetrics.totalRuns,
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="runs">CI Runs &amp; Results</TabsTrigger>
          <TabsTrigger value="discovered">Discovered Tests</TabsTrigger>
          <TabsTrigger value="ai-plan">AI Test Gaps</TabsTrigger>
        </TabsList>

        {/* 1. AUTOMATED CI RUNS & RESULTS */}
        <TabsContent value="runs" className="space-y-5 text-xs">
          {canWriteQa && activeRepo && (
            <form
              onSubmit={handleTriggerCiRun}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2"
            >
              <span className="text-[11px] font-medium text-muted-foreground">
                Trigger GitHub Action:
              </span>
              <div className="min-w-[180px] flex-1">
                {detectedWorkflows.length > 0 ? (
                  <Select value={ciWorkflowId} onValueChange={setCiWorkflowId}>
                    <SelectTrigger className="h-8 w-full min-w-0 bg-card font-mono text-xs [&>span]:truncate">
                      <SelectValue placeholder="Select workflow" />
                    </SelectTrigger>
                    <SelectContent>
                      {detectedWorkflows.map((wf) => (
                        <SelectItem key={wf} value={wf}>{wf}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={ciWorkflowId}
                    onChange={(e) => setCiWorkflowId(e.target.value)}
                    placeholder="e.g. .github/workflows/ci.yml"
                    className="h-8 bg-card font-mono text-xs"
                  />
                )}
              </div>
              <div className="w-36 min-w-0">
                <Select value={ciBranch} onValueChange={setCiBranch}>
                  <SelectTrigger className="h-8 w-full min-w-0 bg-card font-mono text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {repoBranches.map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" size="sm" className="h-8" disabled={isPending || !ciWorkflowId.trim()}>
                <Play className="mr-1 h-3 w-3" />
                Run
              </Button>
            </form>
          )}

          {unIngestedWorkflowRuns.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-foreground">
                  Recent Actions Runs Ready to Inspect
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  {unIngestedWorkflowRuns.length} run(s)
                </span>
              </div>
              <HairlineList>
                {unIngestedWorkflowRuns.slice(0, 6).map((wf) => {
                  const tone =
                    wf.conclusion === "success"
                      ? "PASSED"
                      : wf.conclusion === "failure"
                        ? "FAILED"
                        : "RUNNING";
                  return (
                    <div
                      key={wf.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-muted/25"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${qaStatusDotClass(tone)}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-foreground">
                              {wf.name} {wf.runNumber ? `#${wf.runNumber}` : ""}
                            </span>
                            <Badge variant="outline" className={`text-[10px] ${qaStatusBadgeClass(tone)}`}>
                              {wf.conclusion ?? wf.status}
                            </Badge>
                          </div>
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            {wf.repository.fullName} · {wf.branch ?? "branch"}
                            {wf.startedAt ? ` · ${formatRelativeTime(wf.startedAt)}` : ""}
                          </p>
                        </div>
                      </div>
                      {canWriteQa && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          disabled={ingestingGhRunId === wf.githubRunId}
                          onClick={() => {
                            setIngestingGhRunId(wf.githubRunId);
                            startTransition(async () => {
                              try {
                                const res = await ingestGithubCiRunResultsAction(
                                  wf.repositoryId,
                                  wf.githubRunId,
                                );
                                if (!res.ok) {
                                  setToast({ type: "error", message: res.error });
                                } else {
                                  setExpandedRunId(res.run.id);
                                  setToast({
                                    type: "success",
                                    message: "Ingested workflow jobs, artifacts, and test results.",
                                  });
                                  router.refresh();
                                }
                              } finally {
                                setIngestingGhRunId(null);
                              }
                            });
                          }}
                        >
                          {ingestingGhRunId === wf.githubRunId ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <FlaskConical className="mr-1 h-3 w-3" />
                          )}
                          Inspect Results
                        </Button>
                      )}
                    </div>
                  );
                })}
              </HairlineList>
            </div>
          )}

          {scopedRuns.length === 0 ? (
            <EmptySection
              icon={Play}
              title="No CI test runs ingested yet"
              description="Click Sync CI Runs above or run a GitHub Actions workflow to inspect jobs, individual test pass/fail results, and AI failure diagnosis."
            />
          ) : (
            <HairlineList>
              {scopedRuns.map((run) => {
                const isExpanded = expandedRunId === run.id;
                return (
                  <div key={run.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${qaStatusDotClass(run.status)}`} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-semibold text-foreground">{run.name}</span>
                            <Badge variant="outline" className={`text-[10px] ${qaStatusBadgeClass(run.status)}`}>
                              {run.status}
                            </Badge>
                            {run.totalCount > 0 && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {run.passedCount}/{run.totalCount} passed
                                {run.failedCount > 0 ? ` · ${run.failedCount} failed` : ""}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                            {run.repository?.fullName ?? run.project?.code ?? "CI"}
                            {run.branch ? ` · ${run.branch}` : ""}
                            {` · ${formatRelativeTime(run.startedAt)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant={isExpanded ? "default" : "outline"}
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() =>
                            setExpandedRunId((prev) => (prev === run.id ? null : run.id))
                          }
                        >
                          <FlaskConical className="mr-1 h-3 w-3" />
                          {isExpanded ? "Hide" : "Results"}
                        </Button>
                        {canWriteQa && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px]"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await syncCiQaRunAction(run.id);
                                if (!res.ok) setToast({ type: "error", message: res.error });
                                else {
                                  setToast({ type: "success", message: "Synced CI jobs and test results." });
                                  setExpandedRunId(run.id);
                                  router.refresh();
                                }
                              })
                            }
                          >
                            <RefreshCw className="mr-1 h-3 w-3" />
                            Sync
                          </Button>
                        )}
                        {run.githubRunUrl && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" asChild>
                            <a href={run.githubRunUrl} target="_blank" rel="noreferrer" title="Open in GitHub">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3">
                        <CiRunResultsPanel
                          run={run}
                          canCreateIssue={canWriteQa}
                          creatingIssueForId={creatingIssueForId}
                          onCreateIssue={handleCreateIssueFromResult}
                          onClose={() => setExpandedRunId(null)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </HairlineList>
          )}
        </TabsContent>

        {/* 2. DISCOVERED TESTS */}
        <TabsContent value="discovered" className="space-y-4 text-xs">
          {scopedDiscoveredTests.length === 0 && canWriteQa && activeRepo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-card/60 px-4 py-3">
              <div>
                <p className="font-semibold text-foreground">
                  No tests indexed yet for {activeRepo.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Scan {activeRepo.defaultBranch} to detect unit, integration, API, and E2E tests automatically.
                </p>
              </div>
              <Button
                size="sm"
                disabled={detectingTests}
                onClick={() => void handleDetectTests(activeRepo.id)}
              >
                {detectingTests ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ScanSearch className="mr-1.5 h-3.5 w-3.5" />
                )}
                Detect Tests Now
              </Button>
            </div>
          )}
          <DiscoveredTestsTree tests={scopedDiscoveredTests} />
        </TabsContent>

        {/* 3. AI TEST GAPS */}
        <TabsContent value="ai-plan" className="space-y-5 text-xs">
          <div className="flex items-start gap-2.5 rounded-[10px] border border-border/80 bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">
                How Automated Test Gap Analysis works
              </p>
              <p className="leading-relaxed">
                Compares{" "}
                <span className="font-mono text-foreground">
                  {activeRepo ? activeRepo.fullName : activeProject?.name}
                </span>
                &apos;s{" "}
                <span className="font-medium text-foreground">
                  {projectMetrics.totalDiscovered} discovered test(s)
                </span>{" "}
                and detected test framework against indexed API routes, controllers, services, and an optional Azure Boards ticket to pinpoint missing edge cases, RBAC/validation checks, and generate copy-ready test suites.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleGenerateAiPlan}
            className="space-y-3 rounded-[10px] border border-border bg-card p-4"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-text" />
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Automated Test Gap Analyzer
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Inspects {activeRepo ? activeRepo.fullName : activeProject?.name} and generates framework-native test code snippets.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Azure Work Item (Optional)</Label>
                <Select value={aiWorkItemId} onValueChange={setAiWorkItemId}>
                  <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {data.workItems
                      .filter((w) => w.projectId === activeProject?.id)
                      .slice(0, 50)
                      .map((w) => (
                        <SelectItem key={w.id} value={w.id}>#{w.externalId} · {w.title}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Focus / Module / Edge Cases</Label>
                <div className="flex gap-2">
                  <Input
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="e.g. Auth OAuth refresh, RBAC permission checks..."
                    className="h-8.5 text-xs"
                  />
                  {canWriteQa && (
                    <Button type="submit" size="sm" className="h-8.5 shrink-0" disabled={isPending}>
                      {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                      Analyze
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </form>

          {aiResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">
                  Suggested Automated Tests ({aiResult.suggestions.length}) · {aiResult.framework}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Evaluated against {aiResult.discoveredCount} indexed test(s)
                </span>
              </div>
              {aiResult.contextFiles.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Inspected repository context:
                  </span>
                  {aiResult.contextFiles.map((file) => (
                    <span
                      key={file}
                      className="rounded border border-border/70 bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground"
                    >
                      {file}
                    </span>
                  ))}
                </div>
              )}
              <HairlineList>
                {aiResult.suggestions.map((sug, idx) => (
                  <div key={idx} className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-foreground">{sug.title}</span>
                          <Badge variant="outline" className="text-[10px]">{sug.testCategory}</Badge>
                          <Badge variant="secondary" className="text-[10px]">{sug.framework}</Badge>
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground">{sug.targetFilePath}</p>
                        <p className="text-muted-foreground">{sug.rationale}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => void handleCopySnippet(idx, sug.codeSnippet)}
                      >
                        {copiedIdx === idx ? (
                          <Check className="mr-1 h-3 w-3 text-status-success" />
                        ) : (
                          <Copy className="mr-1 h-3 w-3" />
                        )}
                        {copiedIdx === idx ? "Copied" : "Copy"}
                      </Button>
                    </div>
                    <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] text-foreground">
                      {sug.codeSnippet}
                    </pre>
                  </div>
                ))}
              </HairlineList>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
