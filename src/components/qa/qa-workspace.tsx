"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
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
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { DiscoveredTestsTree } from "@/components/qa/discovered-tests-tree";
import { CiRunResultsPanel } from "@/components/qa/ci-run-results-panel";
import {
  createIssueFromCiResultAction,
  detectRepositoryTestsAction,
  generateAiTestPlanAction,
  ingestGithubCiRunResultsAction,
  syncCiQaRunAction,
  syncRepositoryCiRunsAction,
  triggerCiQaRunAction,
  updateQaTestProfileAction,
  updateReleaseQaSignOffAction,
} from "@/lib/actions/qa";
import { formatRelativeTime } from "@/lib/constants";
import type {
  AiTestGapSuggestion,
  QaTestProfileItem,
  QaWorkspaceResponse,
} from "@/lib/services/qa";

const VALID_TABS = new Set(["runs", "discovered", "ai-plan", "profiles", "gates"]);

function statusBadgeClass(status: string): string {
  switch (status) {
    case "PASSED":
    case "APPROVED":
      return "border-status-success/40 bg-status-success/10 text-status-success";
    case "FAILED":
    case "BLOCKED":
    case "CRITICAL":
    case "HIGH":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "RUNNING":
    case "PENDING":
    case "MEDIUM":
      return "border-status-warning/40 bg-status-warning/10 text-status-warning";
    default:
      return "border-border bg-muted/40 text-muted-foreground";
  }
}

export function QaWorkspace({
  data,
  canWriteQa,
  canApproveQa,
  initialProjectId,
  initialTab,
}: {
  data: QaWorkspaceResponse;
  canWriteQa: boolean;
  canApproveQa: boolean;
  initialProjectId?: string;
  initialTab?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeTab, setActiveTab] = useState(() =>
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "runs",
  );

  // Project-first hierarchy: always anchor QA under the selected Project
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

  const [selectedRepoId, setSelectedRepoId] = useState(
    projectRepos[0]?.id ?? "",
  );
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

  // Profile verification modal state
  const [editingProfile, setEditingProfile] = useState<QaTestProfileItem | null>(null);
  const [profSetup, setProfSetup] = useState("");
  const [profCleanup, setProfCleanup] = useState("");
  const [profLimitations, setProfLimitations] = useState("");
  const [profRuntime, setProfRuntime] = useState("");
  const [profUnitCmd, setProfUnitCmd] = useState("");

  const detectedWorkflows = activeRepo?.testProfile?.ciWorkflows ?? [];
  const repoBranches = useMemo(() => {
    const list = (activeRepo?.branches ?? []).map((b) => b.name);
    if (list.length > 0) return list;
    return [activeRepo?.defaultBranch ?? "main"];
  }, [activeRepo]);

  const scopedRuns = useMemo(
    () =>
      data.runs.filter((r) =>
        activeProject ? r.project?.id === activeProject.id : true,
      ),
    [data.runs, activeProject],
  );

  const ingestedGhRunIds = useMemo(
    () => new Set(data.runs.map((r) => r.githubRunId).filter(Boolean)),
    [data.runs],
  );

  const unIngestedWorkflowRuns = useMemo(
    () =>
      data.recentWorkflowRuns.filter((wf) => {
        if (activeProject && wf.repository.projectId !== activeProject.id) return false;
        return !ingestedGhRunIds.has(wf.githubRunId);
      }),
    [data.recentWorkflowRuns, activeProject, ingestedGhRunIds],
  );

  const scopedProfiles = useMemo(
    () =>
      data.testProfiles.filter((p) =>
        activeProject ? p.projectId === activeProject.id : true,
      ),
    [data.testProfiles, activeProject],
  );

  const scopedReleases = useMemo(
    () =>
      data.releases.filter((r) =>
        activeProject ? r.projectId === activeProject.id : true,
      ),
    [data.releases, activeProject],
  );

  const scopedDiscoveredTests = useMemo(
    () =>
      data.discoveredTests.filter((t) => {
        if (activeProject && t.projectId !== activeProject.id) return false;
        return true;
      }),
    [data.discoveredTests, activeProject],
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
    const verifiedProfiles = scopedProfiles.filter((p) => p.isVerified).length;

    return {
      totalDiscovered,
      skippedCount,
      focusedCount,
      totalRuns,
      failingRuns,
      passedAssertions,
      executedAssertions,
      passRate,
      verifiedProfiles,
    };
  }, [scopedDiscoveredTests, scopedRuns, scopedProfiles]);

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
    const nextRepo = projectRepos.find((r) => r.id === repoId);
    if (nextRepo) {
      setCiBranch(nextRepo.defaultBranch);
      setCiWorkflowId(nextRepo.testProfile?.ciWorkflows[0] ?? "");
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
        message: "Dispatched CI workflow. Click Sync Results once GitHub finishes.",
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

  function handleSaveProfileEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProfile) return;
    startTransition(async () => {
      const nextCommands = { ...(editingProfile.testCommands ?? {}) };
      if (profUnitCmd.trim()) nextCommands.unit = profUnitCmd.trim();
      const res = await updateQaTestProfileAction(editingProfile.repositoryId, {
        runtimeVersions: profRuntime.trim() || null,
        setupInstructions: profSetup.trim() || null,
        cleanupInstructions: profCleanup.trim() || null,
        knownLimitations: profLimitations.trim() || null,
        testCommands: nextCommands,
        isVerified: true,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setEditingProfile(null);
      setToast({ type: "success", message: "Repository test profile verified." });
      router.refresh();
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

      {/* Project-First Hierarchy Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-[10px] border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-60 min-w-0 space-y-1">
            <Label className="text-[11px] text-muted-foreground">Project</Label>
            <Select value={activeProject?.id ?? ""} onValueChange={handleSelectProject}>
              <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue placeholder="Select project" />
              </SelectTrigger>
              <SelectContent>
                {data.projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-64 min-w-0 space-y-1">
            <Label className="text-[11px] text-muted-foreground">Repository under Project</Label>
            <Select
              value={activeRepo?.id ?? "NONE"}
              onValueChange={(v) => v !== "NONE" && handleSelectRepo(v)}
              disabled={projectRepos.length === 0}
            >
              <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue placeholder="No repositories connected" />
              </SelectTrigger>
              <SelectContent>
                {projectRepos.length === 0 ? (
                  <SelectItem value="NONE">No repositories linked</SelectItem>
                ) : (
                  projectRepos.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.fullName}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {canWriteQa && activeRepo && (
          <div className="flex flex-wrap items-center gap-2">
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
          </div>
        )}
      </div>

      {/* Project-Scoped Automated QA Metrics */}
      <MetricStrip
        items={[
          {
            label: "Discovered Tests",
            value: projectMetrics.totalDiscovered,
            hint: `${projectMetrics.skippedCount} skipped · ${projectMetrics.focusedCount} focused`,
          },
          {
            label: "CI Pass Rate",
            value: `${projectMetrics.passRate}%`,
            hint:
              projectMetrics.executedAssertions > 0
                ? `${projectMetrics.passedAssertions}/${projectMetrics.executedAssertions} assertions passed`
                : `${projectMetrics.totalRuns} workflow run(s)`,
          },
          {
            label: "CI Runs",
            value: projectMetrics.totalRuns,
            hint: `${projectMetrics.failingRuns} failing`,
          },
          {
            label: "Verified Repos",
            value: `${projectMetrics.verifiedProfiles}/${scopedProfiles.length}`,
            hint: activeProject ? `${activeProject.code} test profiles` : "Test profiles",
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="runs">CI Runs &amp; Results</TabsTrigger>
          <TabsTrigger value="discovered">Discovered Tests</TabsTrigger>
          <TabsTrigger value="ai-plan">AI Test Gap Analyzer</TabsTrigger>
          <TabsTrigger value="profiles">Repo Test Profiles</TabsTrigger>
          <TabsTrigger value="gates">Quality Gates &amp; Sign-off</TabsTrigger>
        </TabsList>

        {/* 1. AUTOMATED CI RUNS & RESULTS */}
        <TabsContent value="runs" className="space-y-5 text-xs">
          {canWriteQa && activeRepo && (
            <form
              onSubmit={handleTriggerCiRun}
              className="space-y-3 rounded-[10px] border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-foreground">
                  Run Automated Tests via GitHub Actions ({activeRepo.fullName})
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Dispatches workflow &amp; ingests JUnit / Vitest / Jest / Playwright reports
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Workflow</Label>
                  {detectedWorkflows.length > 0 ? (
                    <Select value={ciWorkflowId} onValueChange={setCiWorkflowId}>
                      <SelectTrigger className="h-8.5 w-full min-w-0 font-mono text-xs [&>span]:truncate">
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
                      className="h-8.5 font-mono text-xs"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Branch</Label>
                  <div className="flex gap-2">
                    <Select value={ciBranch} onValueChange={setCiBranch}>
                      <SelectTrigger className="h-8.5 w-full min-w-0 font-mono text-xs [&>span]:truncate">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {repoBranches.map((b) => (
                          <SelectItem key={b} value={b}>{b}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button type="submit" size="sm" disabled={isPending || !ciWorkflowId.trim()}>
                      <Play className="mr-1 h-3.5 w-3.5" />
                      Run
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {unIngestedWorkflowRuns.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">
                Recent Repository Actions Runs Ready to Inspect ({unIngestedWorkflowRuns.length})
              </h4>
              <HairlineList>
                {unIngestedWorkflowRuns.slice(0, 8).map((wf) => (
                  <div key={wf.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {wf.name} {wf.runNumber ? `#${wf.runNumber}` : ""}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${statusBadgeClass(
                            wf.conclusion === "success"
                              ? "PASSED"
                              : wf.conclusion === "failure"
                                ? "FAILED"
                                : "RUNNING",
                          )}`}
                        >
                          {wf.conclusion ?? wf.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {wf.repository.fullName} · {wf.branch ?? "branch"}
                        {wf.startedAt ? ` · ${formatRelativeTime(wf.startedAt)}` : ""}
                      </p>
                    </div>
                    {canWriteQa && (
                      <Button
                        size="sm"
                        variant="outline"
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
                        Inspect &amp; Ingest Results
                      </Button>
                    )}
                  </div>
                ))}
              </HairlineList>
            </div>
          )}

          {scopedRuns.length === 0 ? (
            <EmptySection
              icon={Play}
              title="No CI test runs ingested for this project"
              description="Click Sync CI Runs above or trigger a GitHub Actions workflow to inspect jobs, test counts, and AI failure diagnosis."
            />
          ) : (
            <div className="space-y-3">
              {scopedRuns.map((run) => (
                <div key={run.id} className="space-y-2.5 rounded-[10px] border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{run.name}</span>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(run.status)}`}>
                          {run.status}
                        </Badge>
                        {run.totalCount > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {run.passedCount} passed · {run.failedCount} failed
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {run.repository?.fullName ?? run.project?.code ?? "CI"}
                        {run.branch ? ` · ${run.branch}` : ""}
                        {` · ${formatRelativeTime(run.startedAt)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant={expandedRunId === run.id ? "default" : "outline"}
                        onClick={() =>
                          setExpandedRunId((prev) => (prev === run.id ? null : run.id))
                        }
                      >
                        <FlaskConical className="mr-1 h-3 w-3" />
                        {expandedRunId === run.id ? "Hide Details" : "Inspect Results"}
                      </Button>
                      {run.githubRunUrl && (
                        <Button size="sm" variant="outline" asChild>
                          <a href={run.githubRunUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-1 h-3 w-3" />
                            GitHub Run
                          </a>
                        </Button>
                      )}
                      {canWriteQa && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await syncCiQaRunAction(run.id);
                              if (!res.ok) setToast({ type: "error", message: res.error });
                              else {
                                setToast({ type: "success", message: "Synced CI jobs, artifacts, and test results." });
                                setExpandedRunId(run.id);
                                router.refresh();
                              }
                            })
                          }
                        >
                          <RefreshCw className="mr-1 h-3 w-3" />
                          Sync Results
                        </Button>
                      )}
                    </div>
                  </div>

                  {expandedRunId === run.id ? (
                    <CiRunResultsPanel
                      run={run}
                      canCreateIssue={canWriteQa}
                      creatingIssueForId={creatingIssueForId}
                      onCreateIssue={handleCreateIssueFromResult}
                      onClose={() => setExpandedRunId(null)}
                    />
                  ) : (
                    run.logsSummary && (
                      <p className="rounded bg-muted/30 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                        {run.logsSummary.slice(0, 320)}
                        {run.logsSummary.length > 320 ? "..." : ""}
                      </p>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 2. DISCOVERED TESTS */}
        <TabsContent value="discovered" className="space-y-4 text-xs">
          {scopedDiscoveredTests.length === 0 && canWriteQa && activeRepo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed border-border bg-card px-4 py-3.5">
              <div>
                <p className="font-semibold text-foreground">
                  No tests discovered yet for {activeRepo.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Click Detect Tests to scan the repository tree and extract unit, integration, API, and E2E tests.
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

        {/* 3. AI TEST GAP ANALYZER */}
        <TabsContent value="ai-plan" className="space-y-5 text-xs">
          <form
            onSubmit={handleGenerateAiPlan}
            className="space-y-4 rounded-[10px] border border-border bg-card p-5"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-text" />
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  AI Automated Test Gap Analyzer ({activeProject?.code})
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Inspects {activeRepo ? activeRepo.fullName : "project repositories"}, discovered tests, and Azure DevOps tickets to generate framework-native automated test code.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Azure Work Item under {activeProject?.code} (Optional)</Label>
                <Select value={aiWorkItemId} onValueChange={setAiWorkItemId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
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
                <Input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Auth OAuth refresh, RBAC viewer rejection, webhook signature verification"
                  className="text-xs"
                />
              </div>
            </div>

            {canWriteQa && (
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                Analyze Gaps &amp; Generate Automated Tests
              </Button>
            )}
          </form>

          {aiResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">
                  Suggested Automated Tests ({aiResult.suggestions.length}) · {aiResult.framework}
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Evaluated against {aiResult.discoveredCount} existing discovered test(s)
                </span>
              </div>
              {aiResult.suggestions.map((sug, idx) => (
                <div key={idx} className="space-y-2 rounded-[10px] border border-border bg-card p-4">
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
                      {copiedIdx === idx ? "Copied" : "Copy Snippet"}
                    </Button>
                  </div>
                  <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] text-foreground">
                    {sug.codeSnippet}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 4. REPO TEST PROFILES */}
        <TabsContent value="profiles" className="space-y-4 text-xs">
          {scopedProfiles.length === 0 ? (
            <EmptySection
              icon={ShieldCheck}
              title="No repository test profiles discovered yet"
              description="Click Detect Tests above to inspect this project's GitHub repositories, frameworks, scripts, and CI workflows."
              action={
                canWriteQa && activeRepo ? (
                  <Button size="sm" disabled={detectingTests} onClick={() => void handleDetectTests(activeRepo.id)}>
                    <ScanSearch className="mr-1.5 h-3.5 w-3.5" />
                    Detect Tests Now
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {scopedProfiles.map((prof) => (
                <div key={prof.id} className="space-y-3 rounded-[10px] border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {prof.repository.fullName}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          prof.isVerified
                            ? "border-status-success/40 bg-status-success/10 text-status-success"
                            : "border-status-warning/40 bg-status-warning/10 text-status-warning"
                        }`}
                      >
                        {prof.isVerified ? "Verified Safe" : "Needs Review"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {canWriteQa && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={detectingTests}
                            onClick={() => void handleDetectTests(prof.repositoryId)}
                          >
                            <ScanSearch className="mr-1 h-3 w-3" />
                            Re-scan Tests
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingProfile(prof);
                              setProfSetup(prof.setupInstructions ?? "");
                              setProfCleanup(prof.cleanupInstructions ?? "");
                              setProfLimitations(prof.knownLimitations ?? "");
                              setProfRuntime(prof.runtimeVersions ?? "");
                              setProfUnitCmd(prof.testCommands?.unit ?? prof.testCommands?.test ?? "");
                            }}
                          >
                            Review &amp; Verify
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="text-[11px] text-muted-foreground">Languages &amp; Runtime</p>
                      <p className="mt-0.5 font-medium">
                        {prof.languages.join(", ") || "Unknown"}
                        {prof.runtimeVersions ? ` · ${prof.runtimeVersions}` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Frameworks</p>
                      <p className="mt-0.5 font-medium">{prof.frameworks.join(", ") || "None detected"}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Required Services</p>
                      <p className="mt-0.5 font-medium">{prof.requiredServices.join(", ") || "None"}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground">Package Manager / Files</p>
                      <p className="mt-0.5 font-mono">{prof.packageManager ?? "npm"} · {prof.testFilesCount} test files</p>
                    </div>
                  </div>

                  {prof.setupInstructions && (
                    <pre className="whitespace-pre-wrap rounded bg-muted/30 p-2.5 font-mono text-[11px] text-muted-foreground">
                      {prof.setupInstructions}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 5. AUTOMATED QUALITY GATES & SIGN-OFF */}
        <TabsContent value="gates" className="space-y-4 text-xs">
          {(projectMetrics.failingRuns > 0 || projectMetrics.focusedCount > 0) && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Quality Gate Signal:{" "}
                {projectMetrics.failingRuns > 0
                  ? `${projectMetrics.failingRuns} failing CI run(s)`
                  : ""}
                {projectMetrics.failingRuns > 0 && projectMetrics.focusedCount > 0
                  ? " and "
                  : ""}
                {projectMetrics.focusedCount > 0
                  ? `${projectMetrics.focusedCount} focused (.only) test(s) committed`
                  : ""}
                {" "}detected in {activeProject?.name}.
              </span>
            </div>
          )}

          {scopedReleases.length === 0 ? (
            <EmptySection
              icon={ClipboardCheck}
              title="No releases awaiting QA sign-off"
              description="Create a release inside Release Management for this project to manage automated QA quality gates."
            />
          ) : (
            <HairlineList>
              {scopedReleases.map((rel) => (
                <div key={rel.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{rel.name}</span>
                      <Badge variant="outline" className="font-mono text-[10px]">{rel.version}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{rel.environment}</Badge>
                      <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(rel.qaSignOffStatus)}`}>
                        QA: {rel.qaSignOffStatus}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {rel.project.code} {rel.qaSummary ? `· ${rel.qaSummary}` : ""}
                    </p>
                  </div>
                  {canApproveQa && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateReleaseQaSignOffAction(rel.id, {
                              qaSignOffStatus: "PASSED",
                              qaSummary: `${projectMetrics.passRate}% CI pass rate · ${projectMetrics.totalDiscovered} automated tests indexed`,
                            });
                            if (!res.ok) setToast({ type: "error", message: res.error });
                            else {
                              setToast({ type: "success", message: `QA approved for ${rel.version}.` });
                              router.refresh();
                            }
                          })
                        }
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-status-success" />
                        Approve QA
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await updateReleaseQaSignOffAction(rel.id, {
                              qaSignOffStatus: "FAILED",
                              qaSummary: `Blocked by ${projectMetrics.failingRuns} failing CI run(s).`,
                            });
                            if (!res.ok) setToast({ type: "error", message: res.error });
                            else router.refresh();
                          })
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>
      </Tabs>

      {/* Edit & Verify Repo Test Profile Dialog */}
      <Dialog open={Boolean(editingProfile)} onOpenChange={(o) => !o && setEditingProfile(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Review &amp; Verify Test Profile</DialogTitle>
            <DialogDescription>
              Confirm safe test commands and setup instructions for {editingProfile?.repository.fullName}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfileEdit} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Runtime Version</Label>
                <Input value={profRuntime} onChange={(e) => setProfRuntime(e.target.value)} placeholder="Node.js 22" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Verified Unit Test Command</Label>
                <Input value={profUnitCmd} onChange={(e) => setProfUnitCmd(e.target.value)} placeholder="npm test" className="font-mono" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Test Setup Instructions</Label>
              <Textarea rows={3} value={profSetup} onChange={(e) => setProfSetup(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cleanup Instructions</Label>
              <Textarea rows={2} value={profCleanup} onChange={(e) => setProfCleanup(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Known Limitations / Missing Configs</Label>
              <Textarea rows={2} value={profLimitations} onChange={(e) => setProfLimitations(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingProfile(null)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Save &amp; Mark Verified</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
