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
  const [projectFilter, setProjectFilter] = useState(initialProjectId || "ALL");
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [creatingIssueForId, setCreatingIssueForId] = useState<string | null>(null);
  const [ingestingGhRunId, setIngestingGhRunId] = useState<string | null>(null);

  const defaultProject = data.projects[0]?.id ?? "";

  // CI trigger form state
  const [ciProjectId, setCiProjectId] = useState(
    initialProjectId && data.projects.some((p) => p.id === initialProjectId)
      ? initialProjectId
      : defaultProject,
  );
  const initialCiRepo = data.projects.find((p) => p.id === (initialProjectId || defaultProject))?.repositories[0];
  const [ciRepoId, setCiRepoId] = useState(initialCiRepo?.id ?? "");
  const [ciWorkflowId, setCiWorkflowId] = useState(
    initialCiRepo?.testProfile?.ciWorkflows[0] ?? "",
  );
  const [ciBranch, setCiBranch] = useState(initialCiRepo?.defaultBranch ?? "main");

  // AI Test Gap Analyzer state
  const [aiProjectId, setAiProjectId] = useState(defaultProject);
  const [aiRepoId, setAiRepoId] = useState("NONE");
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

  const activeCiRepo = useMemo(() => {
    const proj = data.projects.find((p) => p.id === ciProjectId);
    return proj?.repositories.find((r) => r.id === ciRepoId) ?? proj?.repositories[0];
  }, [data.projects, ciProjectId, ciRepoId]);

  const detectedWorkflows = activeCiRepo?.testProfile?.ciWorkflows ?? [];
  const repoBranches = useMemo(() => {
    const list = (activeCiRepo?.branches ?? []).map((b) => b.name);
    if (list.length > 0) return list;
    return [activeCiRepo?.defaultBranch ?? "main"];
  }, [activeCiRepo]);

  const scopedRuns = useMemo(
    () =>
      data.runs.filter((r) =>
        projectFilter === "ALL" ? true : r.project?.id === projectFilter,
      ),
    [data.runs, projectFilter],
  );

  const ingestedGhRunIds = useMemo(
    () => new Set(data.runs.map((r) => r.githubRunId).filter(Boolean)),
    [data.runs],
  );

  const unIngestedWorkflowRuns = useMemo(
    () =>
      data.recentWorkflowRuns.filter((wf) => {
        if (projectFilter !== "ALL" && wf.repository.projectId !== projectFilter) return false;
        return !ingestedGhRunIds.has(wf.githubRunId);
      }),
    [data.recentWorkflowRuns, projectFilter, ingestedGhRunIds],
  );

  const scopedProfiles = useMemo(
    () =>
      data.testProfiles.filter((p) =>
        projectFilter === "ALL" ? true : p.projectId === projectFilter,
      ),
    [data.testProfiles, projectFilter],
  );

  const scopedReleases = useMemo(
    () =>
      data.releases.filter((r) =>
        projectFilter === "ALL" ? true : r.projectId === projectFilter,
      ),
    [data.releases, projectFilter],
  );

  const scopedDiscoveredTests = useMemo(
    () =>
      data.discoveredTests.filter((t) =>
        projectFilter === "ALL" ? true : t.projectId === projectFilter,
      ),
    [data.discoveredTests, projectFilter],
  );

  function handleTriggerCiRun(e: React.FormEvent) {
    e.preventDefault();
    if (!ciProjectId || !ciRepoId || !ciWorkflowId.trim()) return;
    startTransition(async () => {
      const res = await triggerCiQaRunAction({
        projectId: ciProjectId,
        repositoryId: ciRepoId,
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
    if (!ciRepoId) return;
    startTransition(async () => {
      const res = await syncRepositoryCiRunsAction(ciRepoId);
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({
        type: "success",
        message: `Synced ${res.syncedCount} recent CI run(s) and parsed reports.`,
      });
      router.refresh();
    });
  }

  function handleGenerateAiPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!aiProjectId) return;
    startTransition(async () => {
      const res = await generateAiTestPlanAction({
        projectId: aiProjectId,
        repositoryId: aiRepoId === "NONE" ? null : aiRepoId,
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

  return (
    <div className="space-y-6">
      <FloatingToast toast={toast} onDismiss={() => setToast(null)} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-60 min-w-0">
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
              <SelectValue placeholder="All Projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Projects</SelectItem>
              {data.projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {canWriteQa && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("ai-plan")}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              AI Test Gaps
            </Button>
            {ciRepoId && (
              <Button
                size="sm"
                disabled={isPending}
                onClick={handleSyncLatestRepoCiRuns}
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Sync Latest CI Runs
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Automated QA Metrics */}
      <MetricStrip
        items={[
          {
            label: "Discovered Tests",
            value: data.metrics.totalDiscoveredTests,
            hint: `${data.metrics.discoveredSkippedCount} skipped · ${data.metrics.discoveredFocusedCount} focused`,
          },
          {
            label: "CI Pass Rate",
            value: `${data.metrics.ciPassRate}%`,
            hint:
              data.metrics.executedCiResults > 0
                ? `${data.metrics.passedCiResults}/${data.metrics.executedCiResults} assertions passed`
                : `${data.metrics.totalCiRuns} workflow run(s)`,
          },
          {
            label: "CI Runs",
            value: data.metrics.totalCiRuns,
            hint: `${data.metrics.failingRuns} failing`,
          },
          {
            label: "Verified Repos",
            value: `${data.metrics.verifiedProfiles}/${data.testProfiles.length}`,
            hint: "Auto-discovered test profiles",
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
          {canWriteQa && (
            <form
              onSubmit={handleTriggerCiRun}
              className="space-y-3 rounded-[10px] border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-foreground">
                  Run Automated Tests via GitHub Actions
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Dispatches repository workflow &amp; ingests JUnit / Vitest / Jest / Playwright reports
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Project</Label>
                  <Select
                    value={ciProjectId}
                    onValueChange={(v) => {
                      setCiProjectId(v);
                      const proj = data.projects.find((p) => p.id === v);
                      const nextRepo = proj?.repositories[0];
                      setCiRepoId(nextRepo?.id ?? "");
                      setCiBranch(nextRepo?.defaultBranch ?? "main");
                      setCiWorkflowId(nextRepo?.testProfile?.ciWorkflows[0] ?? "");
                    }}
                  >
                    <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {data.projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Repository</Label>
                  <Select
                    value={ciRepoId}
                    onValueChange={(repoId) => {
                      setCiRepoId(repoId);
                      const proj = data.projects.find((p) => p.id === ciProjectId);
                      const nextRepo = proj?.repositories.find((r) => r.id === repoId);
                      if (nextRepo) {
                        setCiBranch(nextRepo.defaultBranch);
                        setCiWorkflowId(nextRepo.testProfile?.ciWorkflows[0] ?? "");
                      }
                    }}
                  >
                    <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                      <SelectValue placeholder="Select repo" />
                    </SelectTrigger>
                    <SelectContent>
                      {(data.projects.find((p) => p.id === ciProjectId)?.repositories ?? []).map((r) => (
                        <SelectItem key={r.id} value={r.id}>{r.fullName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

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
                    <Button type="submit" size="sm" disabled={isPending || !ciRepoId || !ciWorkflowId.trim()}>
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
                        <Badge variant="outline" className="text-[10px]">
                          {wf.repository.project.code}
                        </Badge>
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
              title="No CI test runs ingested yet"
              description="Click Sync Latest CI Runs above or trigger a GitHub Actions workflow to inspect jobs, test counts, and AI failure diagnosis."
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
                        {run.project?.code ?? "CI"}
                        {run.repository ? ` · ${run.repository.fullName}` : ""}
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
                <h3 className="text-sm font-semibold text-foreground">AI Automated Test Gap Analyzer</h3>
                <p className="text-[11px] text-muted-foreground">
                  Inspects your repository framework, existing discovered tests, Azure tickets, and PR changes to produce ready-to-add automated test code.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Project</Label>
                <Select value={aiProjectId} onValueChange={setAiProjectId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {data.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Repository Context (Optional)</Label>
                <Select value={aiRepoId} onValueChange={setAiRepoId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">All Project Repos</SelectItem>
                    {(data.projects.find((p) => p.id === aiProjectId)?.repositories ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.fullName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Azure Work Item (Optional)</Label>
                <Select value={aiWorkItemId} onValueChange={setAiWorkItemId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {data.workItems
                      .filter((w) => w.projectId === aiProjectId)
                      .slice(0, 50)
                      .map((w) => (
                        <SelectItem key={w.id} value={w.id}>#{w.externalId} · {w.title}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Focus / Module / Edge Cases</Label>
              <Input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Auth OAuth token refresh, RBAC viewer rejection, webhook signature verification"
                className="text-xs"
              />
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
              title="No repository test profiles discovered"
              description="Connect and sync a GitHub repository inside a Project to detect its frameworks, commands, services, and CI workflows."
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
                      <Badge variant="outline" className="text-[10px]">{prof.project.code}</Badge>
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
                    {canWriteQa && (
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
                    )}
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
          {(data.metrics.failingRuns > 0 || data.metrics.discoveredFocusedCount > 0) && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Quality Gate Signal:{" "}
                {data.metrics.failingRuns > 0
                  ? `${data.metrics.failingRuns} failing CI run(s)`
                  : ""}
                {data.metrics.failingRuns > 0 && data.metrics.discoveredFocusedCount > 0
                  ? " and "
                  : ""}
                {data.metrics.discoveredFocusedCount > 0
                  ? `${data.metrics.discoveredFocusedCount} focused (.only) test(s) committed`
                  : ""}
                {" "}detected across active repositories.
              </span>
            </div>
          )}

          {scopedReleases.length === 0 ? (
            <EmptySection
              icon={ClipboardCheck}
              title="No releases awaiting QA sign-off"
              description="Create a release inside Release Management to manage automated QA quality gates."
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
                              qaSummary: `${data.metrics.ciPassRate}% CI pass rate · ${data.metrics.totalDiscoveredTests} automated tests indexed`,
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
                              qaSummary: `Blocked by ${data.metrics.failingRuns} failing CI run(s).`,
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
