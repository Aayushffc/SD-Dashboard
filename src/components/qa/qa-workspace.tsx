"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FlaskConical,
  Layers,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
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
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  createQaDefectAction,
  createQaSuiteAction,
  createQaTestCaseAction,
  deleteQaSuiteAction,
  deleteQaTestCaseAction,
  generateAiTestPlanAction,
  pushQaDefectAction,
  recordManualQaRunAction,
  syncCiQaRunAction,
  triggerCiQaRunAction,
  updateQaDefectAction,
  updateQaTestProfileAction,
  updateReleaseQaSignOffAction,
} from "@/lib/actions/qa";
import { DiscoveredTestsTree } from "@/components/qa/discovered-tests-tree";
import { CiRunResultsPanel } from "@/components/qa/ci-run-results-panel";
import { formatRelativeTime } from "@/lib/constants";
import type {
  QaAutomationStatus,
  QaDefectStatus,
  QaExecutionStatus,
  QaSeverity,
  QaTestCaseItem,
  QaTestProfileItem,
  QaTestType,
  QaWorkspaceResponse,
} from "@/lib/services/qa";

interface QaWorkspaceProps {
  data: QaWorkspaceResponse;
  canWriteQa: boolean;
  canApproveQa: boolean;
  initialProjectId?: string;
  initialTab?: string;
}

const TEST_TYPES: QaTestType[] = [
  "UNIT",
  "INTEGRATION",
  "API",
  "E2E",
  "UI",
  "MOBILE",
  "PERFORMANCE",
  "SECURITY",
  "MANUAL",
  "CODE_QUALITY",
];

const VALID_TABS = new Set([
  "cases",
  "discovered",
  "suites",
  "runs",
  "ai-plan",
  "defects",
  "profiles",
  "gates",
]);

function statusBadgeClass(status: string): string {
  switch (status) {
    case "PASSED":
    case "APPROVED":
    case "VERIFIED":
    case "RESOLVED":
      return "border-status-success/40 bg-status-success/10 text-status-success";
    case "FAILED":
    case "REJECTED":
    case "CRITICAL":
    case "HIGH":
    case "OPEN":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "BLOCKED":
    case "RUNNING":
    case "IN_PROGRESS":
    case "PENDING":
      return "border-status-warning/40 bg-status-warning/10 text-status-warning";
    default:
      return "text-muted-foreground";
  }
}

export function QaWorkspace({
  data,
  canWriteQa,
  canApproveQa,
  initialProjectId,
  initialTab,
}: QaWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeTab, setActiveTab] = useState(
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "cases",
  );
  const [projectFilter, setProjectFilter] = useState(
    initialProjectId || "ALL",
  );

  // Filters
  const [caseSearch, setCaseSearch] = useState("");
  const [caseTypeFilter, setCaseTypeFilter] = useState("ALL");
  const [caseStatusFilter, setCaseStatusFilter] = useState("ALL");
  const [ticketFilter, setTicketFilter] = useState("ALL");
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  // Create Case Dialog
  const [caseDialogOpen, setCaseDialogOpen] = useState(false);
  const [tcProjectId, setTcProjectId] = useState(
    data.projects[0]?.id ?? "",
  );
  const [tcTitle, setTcTitle] = useState("");
  const [tcDescription, setTcDescription] = useState("");
  const [tcPreconditions, setTcPreconditions] = useState("");
  const [tcStepsText, setTcStepsText] = useState("");
  const [tcExpectedResult, setTcExpectedResult] = useState("");
  const [tcTestData, setTcTestData] = useState("");
  const [tcType, setTcType] = useState<QaTestType>("API");
  const [tcPriority, setTcPriority] = useState<QaSeverity>("HIGH");
  const [tcAutomation, setTcAutomation] = useState<QaAutomationStatus>("MANUAL");
  const [tcFramework, setTcFramework] = useState("");
  const [tcFilePath, setTcFilePath] = useState("");
  const [tcWorkItemId, setTcWorkItemId] = useState("NONE");
  const [tcSuiteId, setTcSuiteId] = useState("NONE");

  // Create Suite Dialog
  const [suiteDialogOpen, setSuiteDialogOpen] = useState(false);
  const [suiteProjectId, setSuiteProjectId] = useState(
    data.projects[0]?.id ?? "",
  );
  const [suiteName, setSuiteName] = useState("");
  const [suiteDescription, setSuiteDescription] = useState("");
  const [suiteType, setSuiteType] = useState<QaTestType>("INTEGRATION");

  // AI Test Planner
  const [aiProjectId, setAiProjectId] = useState(data.projects[0]?.id ?? "");
  const [aiRepoId, setAiRepoId] = useState("NONE");
  const [aiWorkItemId, setAiWorkItemId] = useState("NONE");
  const [aiSuiteName, setAiSuiteName] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");

  // Manual QA Runner Dialog
  const [runnerOpen, setRunnerOpen] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [runnerName, setRunnerName] = useState("");
  const [runnerScope, setRunnerScope] = useState<
    "CASE" | "SUITE" | "TICKET" | "PR" | "REGRESSION"
  >("SUITE");
  const [runnerSuiteId, setRunnerSuiteId] = useState<string | null>(null);
  const [runnerProjectId, setRunnerProjectId] = useState(
    data.projects[0]?.id ?? "",
  );
  const [runnerCases, setRunnerCases] = useState<QaTestCaseItem[]>([]);
  const [runnerStates, setRunnerStates] = useState<
    Record<string, { status: QaExecutionStatus; notes: string; errorMessage: string }>
  >({});

  // CI Trigger state
  const [ciProjectId, setCiProjectId] = useState(data.projects[0]?.id ?? "");
  const [ciRepoId, setCiRepoId] = useState(
    data.projects[0]?.repositories[0]?.id ?? "",
  );
  const [ciWorkflowId, setCiWorkflowId] = useState("");
  const [ciBranch, setCiBranch] = useState(
    data.projects[0]?.repositories[0]?.defaultBranch ?? "main",
  );

  // Create Defect Dialog
  const [defectDialogOpen, setDefectDialogOpen] = useState(false);
  const [defProjectId, setDefProjectId] = useState(data.projects[0]?.id ?? "");
  const [defTitle, setDefTitle] = useState("");
  const [defDescription, setDefDescription] = useState("");
  const [defSeverity, setDefSeverity] = useState<QaSeverity>("HIGH");
  const [defRepro, setDefRepro] = useState("");
  const [defTrace, setDefTrace] = useState("");
  const [defTestCaseId, setDefTestCaseId] = useState<string | null>(null);

  // Edit Repo Test Profile Dialog
  const [editingProfile, setEditingProfile] = useState<QaTestProfileItem | null>(
    null,
  );
  const [profSetup, setProfSetup] = useState("");
  const [profCleanup, setProfCleanup] = useState("");
  const [profLimitations, setProfLimitations] = useState("");
  const [profRuntime, setProfRuntime] = useState("");
  const [profUnitCmd, setProfUnitCmd] = useState("");

  const scopedCases = useMemo(() => {
    const q = caseSearch.trim().toLowerCase();
    return data.testCases.filter((tc) => {
      if (projectFilter !== "ALL" && tc.projectId !== projectFilter) return false;
      if (caseTypeFilter !== "ALL" && tc.testType !== caseTypeFilter) return false;
      if (caseStatusFilter !== "ALL" && tc.lastStatus !== caseStatusFilter) return false;
      if (ticketFilter !== "ALL" && tc.azureWorkItemId !== ticketFilter) return false;
      if (q) {
        const hay = `${tc.code} ${tc.title} ${tc.description ?? ""} ${tc.automatedFilePath ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.testCases, projectFilter, caseTypeFilter, caseStatusFilter, ticketFilter, caseSearch]);

  const scopedSuites = useMemo(
    () =>
      data.suites.filter((s) =>
        projectFilter === "ALL" ? true : s.projectId === projectFilter,
      ),
    [data.suites, projectFilter],
  );

  const scopedRuns = useMemo(
    () =>
      data.runs.filter((r) =>
        projectFilter === "ALL" ? true : r.project?.id === projectFilter,
      ),
    [data.runs, projectFilter],
  );

  const scopedDefects = useMemo(
    () =>
      data.defects.filter((d) =>
        projectFilter === "ALL" ? true : d.project.id === projectFilter,
      ),
    [data.defects, projectFilter],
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

  const scopedWorkItems = useMemo(
    () =>
      data.workItems.filter((w) =>
        projectFilter === "ALL" ? true : w.projectId === projectFilter,
      ),
    [data.workItems, projectFilter],
  );

  const scopedDiscoveredTests = useMemo(
    () =>
      (data.discoveredTests ?? []).filter((t) =>
        projectFilter === "ALL" ? true : t.projectId === projectFilter,
      ),
    [data.discoveredTests, projectFilter],
  );

  function openManualRunner(params: {
    title: string;
    scopeType: "CASE" | "SUITE" | "TICKET" | "PR" | "REGRESSION";
    projectId: string;
    suiteId?: string | null;
    cases: QaTestCaseItem[];
  }) {
    if (params.cases.length === 0) {
      setToast({ type: "error", message: "No test cases selected for execution." });
      return;
    }
    const init: Record<
      string,
      { status: QaExecutionStatus; notes: string; errorMessage: string }
    > = {};
    for (const c of params.cases) {
      init[c.id] = { status: "PASSED", notes: "", errorMessage: "" };
    }
    setRunnerName(params.title);
    setRunnerScope(params.scopeType);
    setRunnerProjectId(params.projectId);
    setRunnerSuiteId(params.suiteId ?? null);
    setRunnerCases(params.cases);
    setRunnerStates(init);
    setRunnerOpen(true);
  }

  function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const preconditions = tcPreconditions
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const steps = tcStepsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [step, expected] = line.split("=>").map((p) => p.trim());
          return { step, expected: expected ?? "" };
        });

      const res = await createQaTestCaseAction({
        projectId: tcProjectId,
        title: tcTitle,
        description: tcDescription || null,
        preconditions,
        steps,
        expectedResult: tcExpectedResult,
        testData: tcTestData || null,
        testType: tcType,
        priority: tcPriority,
        severity: tcPriority,
        automationStatus: tcAutomation,
        framework: tcFramework || null,
        automatedFilePath: tcFilePath || null,
        azureWorkItemId: tcWorkItemId === "NONE" ? null : tcWorkItemId,
        suiteIds: tcSuiteId === "NONE" ? [] : [tcSuiteId],
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setCaseDialogOpen(false);
      setTcTitle("");
      setTcDescription("");
      setTcStepsText("");
      setTcExpectedResult("");
      setTcTestData("");
      setToast({ type: "success", message: `Created test case ${res.testCase.code}.` });
      router.refresh();
    });
  }

  function handleCreateSuite(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createQaSuiteAction({
        projectId: suiteProjectId,
        name: suiteName,
        description: suiteDescription || null,
        suiteType,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setSuiteDialogOpen(false);
      setSuiteName("");
      setSuiteDescription("");
      setToast({ type: "success", message: `Created test suite ${res.suite.code}.` });
      router.refresh();
    });
  }

  function handleGenerateAiPlan(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await generateAiTestPlanAction({
        projectId: aiProjectId,
        repositoryId: aiRepoId === "NONE" ? null : aiRepoId,
        azureWorkItemId: aiWorkItemId === "NONE" ? null : aiWorkItemId,
        suiteName: aiSuiteName.trim() || undefined,
        prompt: aiPrompt.trim() || undefined,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({
        type: "success",
        message: `Generated ${res.createdCount} AI test case(s).`,
      });
      setActiveTab("cases");
      router.refresh();
    });
  }

  function handleSaveManualRun(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const results = runnerCases.map((c) => ({
        testCaseId: c.id,
        status: runnerStates[c.id]?.status ?? "PASSED",
        notes: runnerStates[c.id]?.notes || null,
        errorMessage: runnerStates[c.id]?.errorMessage || null,
      }));
      const res = await recordManualQaRunAction({
        projectId: runnerProjectId,
        name: runnerName,
        scopeType: runnerScope,
        suiteId: runnerSuiteId,
        results,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setRunnerOpen(false);
      setToast({ type: "success", message: `Saved QA run (${res.run.status}).` });
      setActiveTab("runs");
      router.refresh();
    });
  }

  function handleTriggerCiRun(e: React.FormEvent) {
    e.preventDefault();
    if (!ciRepoId || !ciWorkflowId.trim()) return;
    startTransition(async () => {
      const res = await triggerCiQaRunAction({
        projectId: ciProjectId,
        repositoryId: ciRepoId,
        workflowId: ciWorkflowId.trim(),
        ref: ciBranch || "main",
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setToast({ type: "success", message: "CI test workflow triggered." });
      router.refresh();
    });
  }

  function handleCreateDefect(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createQaDefectAction({
        projectId: defProjectId,
        title: defTitle,
        description: defDescription,
        severity: defSeverity,
        reproductionSteps: defRepro || null,
        stackTrace: defTrace || null,
        testCaseId: defTestCaseId,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setDefectDialogOpen(false);
      setDefTitle("");
      setDefDescription("");
      setDefRepro("");
      setDefTrace("");
      setDefTestCaseId(null);
      setToast({ type: "success", message: `Logged defect ${res.defect.code}.` });
      setActiveTab("defects");
      router.refresh();
    });
  }

  function handleSaveProfileEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProfile) return;
    startTransition(async () => {
      const res = await updateQaTestProfileAction(editingProfile.repositoryId, {
        setupInstructions: profSetup || null,
        cleanupInstructions: profCleanup || null,
        knownLimitations: profLimitations || null,
        runtimeVersions: profRuntime || null,
        testCommands: {
          ...(editingProfile.testCommands ?? {}),
          ...(profUnitCmd.trim() ? { unit: profUnitCmd.trim() } : {}),
        },
        isVerified: true,
      });
      if (!res.ok) {
        setToast({ type: "error", message: res.error });
        return;
      }
      setEditingProfile(null);
      setToast({ type: "success", message: "Repository test profile verified and saved." });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <FloatingToast toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-60 min-w-0">
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
              <SelectValue placeholder="Filter by project" />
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
              AI Test Plan
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSuiteDialogOpen(true)}
            >
              <Layers className="mr-1.5 h-3.5 w-3.5" />
              New Suite
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDefectDialogOpen(true)}
            >
              <Bug className="mr-1.5 h-3.5 w-3.5" />
              Log Defect
            </Button>
            <Button size="sm" onClick={() => setCaseDialogOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Test Case
            </Button>
          </div>
        )}
      </div>

      {/* Metrics */}
      <MetricStrip
        items={[
          {
            label: "Discovered Tests",
            value: data.metrics.totalDiscoveredTests ?? scopedDiscoveredTests.length,
            hint: `${data.metrics.discoveredSkippedCount ?? 0} skipped`,
          },
          {
            label: "QA Cases",
            value: data.metrics.totalCases,
            hint: `${data.metrics.automatedCases} automated`,
          },
          {
            label: "Pass Rate",
            value: `${data.metrics.passRate}%`,
            hint: `${data.metrics.totalSuites} suites`,
          },
          {
            label: "Open Defects",
            value: data.metrics.openDefects,
            hint: `${data.metrics.verifiedProfiles} verified repos`,
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="cases">Test Cases</TabsTrigger>
          <TabsTrigger value="discovered">Discovered Tests</TabsTrigger>
          <TabsTrigger value="suites">Test Suites</TabsTrigger>
          <TabsTrigger value="runs">Runs &amp; CI Execution</TabsTrigger>
          <TabsTrigger value="ai-plan">AI Test Planner</TabsTrigger>
          <TabsTrigger value="defects">Defects &amp; Analysis</TabsTrigger>
          <TabsTrigger value="profiles">Repo Discovery Profiles</TabsTrigger>
          <TabsTrigger value="gates">Reporting &amp; Quality Gates</TabsTrigger>
        </TabsList>

        {/* 1. TEST CASES & TICKET QA */}
        <TabsContent value="cases" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={caseSearch}
                onChange={(e) => setCaseSearch(e.target.value)}
                placeholder="Search test code, title, or file path..."
                className="h-8.5 pl-8 text-xs"
              />
            </div>
            <div className="w-40 min-w-0">
              <Select value={caseTypeFilter} onValueChange={setCaseTypeFilter}>
                <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  {TEST_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-36 min-w-0">
              <Select value={caseStatusFilter} onValueChange={setCaseStatusFilter}>
                <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  {(["PENDING", "PASSED", "FAILED", "BLOCKED", "SKIPPED"] as const).map((st) => (
                    <SelectItem key={st} value={st}>{st}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {scopedWorkItems.length > 0 && (
              <div className="w-48 min-w-0">
                <Select value={ticketFilter} onValueChange={setTicketFilter}>
                  <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                    <SelectValue placeholder="Filter by Ticket" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Azure Tickets</SelectItem>
                    {scopedWorkItems.slice(0, 40).map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        #{w.externalId} · {w.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {canWriteQa && scopedCases.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openManualRunner({
                    title:
                      ticketFilter !== "ALL"
                        ? "Ticket QA Verification Run"
                        : "Filtered QA Run",
                    scopeType: ticketFilter !== "ALL" ? "TICKET" : "REGRESSION",
                    projectId: scopedCases[0].projectId,
                    cases: scopedCases.slice(0, 20),
                  })
                }
              >
                <Play className="mr-1.5 h-3.5 w-3.5" />
                Run Filtered ({Math.min(scopedCases.length, 20)})
              </Button>
            )}
          </div>

          {scopedCases.length === 0 ? (
            <EmptySection
              icon={FlaskConical}
              title="No test cases yet"
              description="Create structured test cases manually or generate them using the AI Test Planner."
            />
          ) : (
            <HairlineList>
              {scopedCases.map((tc) => {
                const isExpanded = expandedCaseId === tc.id;
                return (
                  <div key={tc.id} className="px-4 py-3 text-xs">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div
                        className="min-w-0 flex-1 cursor-pointer space-y-1"
                        onClick={() => setExpandedCaseId(isExpanded ? null : tc.id)}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">{tc.code}</span>
                          <span className="font-medium text-foreground">{tc.title}</span>
                          <Badge variant="outline" className="text-[10px]">{tc.testType}</Badge>
                          <Badge variant="secondary" className="text-[10px]">{tc.automationStatus}</Badge>
                          <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(tc.lastStatus)}`}>
                            {tc.lastStatus}
                          </Badge>
                          {tc.isAiGenerated && (
                            <Badge variant="outline" className="text-[10px] text-brand-text">AI</Badge>
                          )}
                          {tc.automationMappings && tc.automationMappings.length > 0 && (
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {tc.automationMappings.length} linked automated
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {tc.project.code}
                          {tc.azureWorkItem ? ` · AB#${tc.azureWorkItem.externalId}` : ""}
                          {tc.automatedFilePath ? ` · ${tc.automatedFilePath}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {canWriteQa && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openManualRunner({
                                title: `Run ${tc.code}`,
                                scopeType: "CASE",
                                projectId: tc.projectId,
                                cases: [tc],
                              })
                            }
                          >
                            <Play className="mr-1 h-3 w-3" />
                            Execute
                          </Button>
                        )}
                        {canApproveQa && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 border-destructive/30 p-0 text-destructive hover:bg-destructive/10"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await deleteQaTestCaseAction(tc.id);
                                if (!res.ok) setToast({ type: "error", message: res.error });
                                else router.refresh();
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-2 rounded-md border border-border/70 bg-muted/20 p-3">
                        {tc.description && <p className="text-muted-foreground">{tc.description}</p>}
                        {tc.preconditions.length > 0 && (
                          <div>
                            <p className="font-semibold text-foreground">Preconditions</p>
                            <ul className="list-disc pl-4 text-muted-foreground">
                              {tc.preconditions.map((pre, i) => <li key={i}>{pre}</li>)}
                            </ul>
                          </div>
                        )}
                        {tc.steps.length > 0 && (
                          <div>
                            <p className="font-semibold text-foreground">Steps</p>
                            <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                              {tc.steps.map((st, i) => (
                                <li key={i}>
                                  <span className="text-foreground">{st.step}</span>
                                  {st.expected ? ` → ${st.expected}` : ""}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}
                        <p>
                          <strong className="text-foreground">Expected Result:</strong>{" "}
                          <span className="text-muted-foreground">{tc.expectedResult}</span>
                        </p>
                        {tc.testData && (
                          <p>
                            <strong className="text-foreground">Test Data:</strong>{" "}
                            <span className="font-mono text-muted-foreground">{tc.testData}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </HairlineList>
          )}
        </TabsContent>

        {/* 2. TEST SUITES */}
        <TabsContent value="suites" className="space-y-4">
          {scopedSuites.length === 0 ? (
            <EmptySection
              icon={Layers}
              title="No test suites created"
              description="Group automated and manual test cases into regression, API smoke, or release acceptance suites."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {scopedSuites.map((suite) => (
                <div key={suite.id} className="space-y-3 rounded-[10px] border border-border bg-card p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">{suite.code}</span>
                        <Badge variant="outline" className="text-[10px]">{suite.suiteType}</Badge>
                      </div>
                      <h4 className="mt-1 text-sm font-semibold text-foreground">{suite.name}</h4>
                      {suite.description && (
                        <p className="mt-0.5 text-muted-foreground">{suite.description}</p>
                      )}
                    </div>
                    {canApproveQa && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 w-7 border-destructive/30 p-0 text-destructive"
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteQaSuiteAction(suite.id);
                            if (!res.ok) setToast({ type: "error", message: res.error });
                            else router.refresh();
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {suite._count.cases} test case(s) · {suite._count.runs} execution(s)
                  </p>
                  {canWriteQa && suite.cases.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openManualRunner({
                          title: `Suite Run · ${suite.name}`,
                          scopeType: "SUITE",
                          projectId: suite.projectId,
                          suiteId: suite.id,
                          cases: data.testCases.filter((tc) =>
                            suite.cases.some((sc) => sc.testCase.id === tc.id),
                          ),
                        })
                      }
                    >
                      <Play className="mr-1.5 h-3.5 w-3.5" />
                      Execute Suite
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 3. RUNS & CI EXECUTION */}
        <TabsContent value="runs" className="space-y-5 text-xs">
          {canWriteQa && (
            <form
              onSubmit={handleTriggerCiRun}
              className="space-y-3 rounded-[10px] border border-border bg-card p-4"
            >
              <h4 className="font-semibold text-foreground">
                Trigger Automated CI Test Execution (GitHub Actions)
              </h4>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Project</Label>
                  <Select
                    value={ciProjectId}
                    onValueChange={(v) => {
                      setCiProjectId(v);
                      const proj = data.projects.find((p) => p.id === v);
                      setCiRepoId(proj?.repositories[0]?.id ?? "");
                      setCiBranch(proj?.repositories[0]?.defaultBranch ?? "main");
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
                  <Select value={ciRepoId} onValueChange={setCiRepoId}>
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
                  <Label className="text-xs">Workflow File / ID</Label>
                  <Input
                    value={ciWorkflowId}
                    onChange={(e) => setCiWorkflowId(e.target.value)}
                    placeholder="e.g. ci.yml or workflow ID"
                    className="h-8.5 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Branch</Label>
                  <div className="flex gap-2">
                    <Input value={ciBranch} onChange={(e) => setCiBranch(e.target.value)} className="h-8.5 font-mono text-xs" />
                    <Button type="submit" size="sm" disabled={isPending || !ciRepoId || !ciWorkflowId.trim()}>
                      <Play className="mr-1 h-3.5 w-3.5" />
                      Run
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {scopedRuns.length === 0 ? (
            <EmptySection
              icon={Play}
              title="No QA runs recorded"
              description="Execute a manual QA suite or trigger an automated GitHub Actions test run."
            />
          ) : (
            <div className="space-y-3">
              {scopedRuns.map((run) => (
                <div key={run.id} className="space-y-2.5 rounded-[10px] border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{run.name}</span>
                        <Badge variant="outline" className="text-[10px]">{run.executionMode}</Badge>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(run.status)}`}>
                          {run.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {run.project?.code ?? "CI"}
                        {run.environment ? ` · ${run.environment}` : ""}
                        {run.branch ? ` · ${run.branch}` : ""}
                        {` · ${formatRelativeTime(run.startedAt)}`}
                        {run.totalCount > 0 ? ` · ${run.passedCount}/${run.totalCount} passed` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {run.executionMode === "AUTOMATED_CI" && (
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
                      )}
                      {run.githubRunUrl && (
                        <Button size="sm" variant="outline" asChild>
                          <a href={run.githubRunUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-1 h-3 w-3" />
                            GitHub Run
                          </a>
                        </Button>
                      )}
                      {canWriteQa && run.executionMode === "AUTOMATED_CI" && (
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
                      onClose={() => setExpandedRunId(null)}
                      onLogDefect={(failure) => {
                        if (run.project?.id) setDefProjectId(run.project.id);
                        setDefTitle(failure.title);
                        setDefDescription(failure.description);
                        setDefTrace(failure.stackTrace);
                        setDefTestCaseId(failure.testCaseId);
                        setDefectDialogOpen(true);
                      }}
                    />
                  ) : (
                    <>
                      {run.logsSummary && (
                        <p className="rounded bg-muted/30 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                          {run.logsSummary}
                        </p>
                      )}
                      {run.results.filter((r) => r.status === "FAILED").map((r) => (
                        <div key={r.id} className="space-y-1 rounded border border-destructive/30 bg-destructive/5 p-2.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-destructive">
                              Failed: {r.testTitle || (r.testCase ? `${r.testCase.code} — ${r.testCase.title}` : "Test case")}
                            </span>
                            {canWriteQa && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10px]"
                                onClick={() => {
                                  if (run.project?.id) setDefProjectId(run.project.id);
                                  setDefTitle(
                                    `Failure in ${r.testTitle || r.testCase?.code || run.name}`,
                                  );
                                  setDefDescription(r.errorMessage || r.notes || "Test failed during QA run.");
                                  setDefTrace(r.stackTrace || "");
                                  setDefTestCaseId(r.testCase?.id ?? null);
                                  setDefectDialogOpen(true);
                                }}
                              >
                                Log Defect
                              </Button>
                            )}
                          </div>
                          {r.aiFailureAnalysis && (
                            <p className="text-foreground"><strong>AI Diagnosis:</strong> {r.aiFailureAnalysis}</p>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 4. AI TEST PLANNER */}
        <TabsContent value="ai-plan">
          <form
            onSubmit={handleGenerateAiPlan}
            className="space-y-4 rounded-[10px] border border-border bg-card p-5 text-xs"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-text" />
              <div>
                <h3 className="text-sm font-semibold text-foreground">AI-Assisted Test Planning</h3>
                <p className="text-[11px] text-muted-foreground">
                  Generates structured test cases from your connected codebase, project documentation, and Azure DevOps tickets.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
                <Label className="text-xs">Azure Work Item / Ticket (Optional)</Label>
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">New Suite Name (Optional)</Label>
                <Input
                  value={aiSuiteName}
                  onChange={(e) => setAiSuiteName(e.target.value)}
                  placeholder="e.g. Auth & RBAC Regression"
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Focus / Acceptance Criteria</Label>
                <Input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Login, OAuth sync, invalid token handling, Viewer permission checks"
                  className="text-xs"
                />
              </div>
            </div>

            {canWriteQa && (
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                Generate Test Cases
              </Button>
            )}
          </form>
        </TabsContent>

        {/* 5. DEFECTS & FAILURE ANALYSIS */}
        <TabsContent value="defects" className="space-y-4 text-xs">
          {scopedDefects.length === 0 ? (
            <EmptySection
              icon={Bug}
              title="No QA defects logged"
              description="Log defects directly or create them from failed QA test results."
            />
          ) : (
            <HairlineList>
              {scopedDefects.map((def) => (
                <div key={def.id} className="space-y-2 px-4 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold">{def.code}</span>
                        <span className="font-medium text-foreground">{def.title}</span>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(def.severity)}`}>
                          {def.severity}
                        </Badge>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(def.status)}`}>
                          {def.status}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">{def.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canWriteQa && (
                        <div className="w-32 min-w-0">
                          <Select
                            value={def.status}
                            onValueChange={(v) =>
                              startTransition(async () => {
                                const res = await updateQaDefectAction(def.id, {
                                  status: v as QaDefectStatus,
                                });
                                if (!res.ok) setToast({ type: "error", message: res.error });
                                else router.refresh();
                              })
                            }
                          >
                            <SelectTrigger className="h-7 w-full min-w-0 text-[11px] [&>span]:truncate">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(["OPEN", "IN_PROGRESS", "RESOLVED", "VERIFIED", "WONT_FIX"] as const).map((s) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      {canWriteQa && !def.azureWorkItemId && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await pushQaDefectAction(def.id, "AZURE_DEVOPS");
                              if (!res.ok) setToast({ type: "error", message: res.error });
                              else {
                                setToast({ type: "success", message: `Created Azure Bug #${res.defect.azureWorkItemId}.` });
                                router.refresh();
                              }
                            })
                          }
                        >
                          Push to Azure Bug
                        </Button>
                      )}
                      {canWriteQa && !def.githubIssueNumber && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await pushQaDefectAction(def.id, "GITHUB");
                              if (!res.ok) setToast({ type: "error", message: res.error });
                              else {
                                setToast({ type: "success", message: `Created GitHub Issue #${res.defect.githubIssueNumber}.` });
                                router.refresh();
                              }
                            })
                          }
                        >
                          Push to GitHub Issue
                        </Button>
                      )}
                      {def.azureWorkItemUrl && (
                        <a href={def.azureWorkItemUrl} target="_blank" rel="noreferrer" className="text-[11px] text-brand-text hover:underline">
                          AB#{def.azureWorkItemId}
                        </a>
                      )}
                      {def.githubIssueUrl && (
                        <a href={def.githubIssueUrl} target="_blank" rel="noreferrer" className="text-[11px] text-brand-text hover:underline">
                          GH#{def.githubIssueNumber}
                        </a>
                      )}
                    </div>
                  </div>
                  {def.aiRootCause && (
                    <p className="rounded bg-muted/30 px-2.5 py-1.5 text-[11px] text-foreground">
                      <strong>Root Cause Analysis:</strong> {def.aiRootCause}
                    </p>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>

        {/* 6. REPOSITORY TEST PROFILES */}
        <TabsContent value="discovered" className="space-y-4 text-xs">
          <DiscoveredTestsTree
            tests={scopedDiscoveredTests}
            suites={scopedSuites}
            canWriteQa={canWriteQa}
            onSuccess={(msg) => setToast({ type: "success", message: msg })}
            onError={(msg) => setToast({ type: "error", message: msg })}
          />
        </TabsContent>

        {/* 6. REPOSITORY TEST PROFILES */}
        <TabsContent value="profiles" className="space-y-4 text-xs">
          {scopedProfiles.length === 0 ? (
            <EmptySection
              icon={ShieldCheck}
              title="No repository test profiles discovered"
              description="Connect and index a GitHub repository inside a Project to detect its frameworks, commands, services, and test setup."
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

        {/* 7. REPORTING & QUALITY GATES */}
        <TabsContent value="gates" className="space-y-4 text-xs">
          {data.metrics.criticalDefects > 0 && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Quality Gate Warning: {data.metrics.criticalDefects} open Critical/High defect(s) require resolution before release approval.
              </span>
            </div>
          )}

          {scopedReleases.length === 0 ? (
            <EmptySection
              icon={ClipboardCheck}
              title="No releases awaiting QA sign-off"
              description="Create a release inside Release Management to manage QA quality gates."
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
                              qaSummary: `${data.metrics.passRate}% pass rate · ${data.metrics.openDefects} open defects`,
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
                              qaSummary: `Blocked by ${data.metrics.openDefects} open defect(s).`,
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

      {/* Create Test Case Dialog */}
      <Dialog open={caseDialogOpen} onOpenChange={setCaseDialogOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>New QA Test Case</DialogTitle>
            <DialogDescription>Define expected behavior, steps, and optional automated file mapping.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCase} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Project</Label>
                <Select value={tcProjectId} onValueChange={setTcProjectId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {data.projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Type</Label>
                <Select value={tcType} onValueChange={(v) => setTcType(v as QaTestType)}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TEST_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input value={tcTitle} onChange={(e) => setTcTitle(e.target.value)} required placeholder="Verify user login with valid credentials" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Priority</Label>
                <Select value={tcPriority} onValueChange={(v) => setTcPriority(v as QaSeverity)}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((p) => (
                      <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Automation</Label>
                <Select value={tcAutomation} onValueChange={(v) => setTcAutomation(v as QaAutomationStatus)}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["MANUAL", "AUTOMATED", "PLANNED"] as const).map((a) => (
                      <SelectItem key={a} value={a}>{a}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Suite (Optional)</Label>
                <Select value={tcSuiteId} onValueChange={setTcSuiteId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {data.suites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Linked Azure Ticket</Label>
                <Select value={tcWorkItemId} onValueChange={setTcWorkItemId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {data.workItems.filter((w) => w.projectId === tcProjectId).slice(0, 40).map((w) => (
                      <SelectItem key={w.id} value={w.id}>#{w.externalId} · {w.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Preconditions (one per line)</Label>
              <Textarea rows={2} value={tcPreconditions} onChange={(e) => setTcPreconditions(e.target.value)} placeholder="User account exists" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Steps (one per line, optional expected after =&gt;)</Label>
              <Textarea rows={3} value={tcStepsText} onChange={(e) => setTcStepsText(e.target.value)} placeholder="Send login request => HTTP 200 returned" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Expected Result</Label>
              <Textarea rows={2} value={tcExpectedResult} onChange={(e) => setTcExpectedResult(e.target.value)} required placeholder="Login succeeds and JWT access token is returned." />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Framework (Optional)</Label>
                <Input value={tcFramework} onChange={(e) => setTcFramework(e.target.value)} placeholder="Vitest / Jest / Playwright" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Automated Test File (Optional)</Label>
                <Input value={tcFilePath} onChange={(e) => setTcFilePath(e.target.value)} placeholder="tests/auth/login.spec.ts" className="font-mono" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Test Data Requirements (Optional)</Label>
              <Input value={tcTestData} onChange={(e) => setTcTestData(e.target.value)} placeholder="Valid email/password fixture or mock JWT" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCaseDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Create Test Case</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Suite Dialog */}
      <Dialog open={suiteDialogOpen} onOpenChange={setSuiteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New QA Test Suite</DialogTitle>
            <DialogDescription>Group manual and automated test cases into a reusable execution suite.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSuite} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Project</Label>
              <Select value={suiteProjectId} onValueChange={setSuiteProjectId}>
                <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {data.projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Suite Name</Label>
              <Input value={suiteName} onChange={(e) => setSuiteName(e.target.value)} required placeholder="Authentication Regression Suite" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Suite Type</Label>
              <Select value={suiteType} onValueChange={(v) => setSuiteType(v as QaTestType)}>
                <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TEST_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} value={suiteDescription} onChange={(e) => setSuiteDescription(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSuiteDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Create Suite</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Interactive Manual QA Runner Dialog */}
      <Dialog open={runnerOpen} onOpenChange={setRunnerOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{runnerName}</DialogTitle>
            <DialogDescription>Record pass/fail/blocked status and failure notes per test case.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveManualRun} className="space-y-3 text-xs">
            {runnerCases.map((tc) => {
              const st = runnerStates[tc.id] ?? { status: "PASSED", notes: "", errorMessage: "" };
              return (
                <div key={tc.id} className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      <span className="font-mono">{tc.code}</span> — {tc.title}
                    </span>
                    <div className="w-32 min-w-0">
                      <Select
                        value={st.status}
                        onValueChange={(v) =>
                          setRunnerStates((prev) => ({
                            ...prev,
                            [tc.id]: { ...st, status: v as QaExecutionStatus },
                          }))
                        }
                      >
                        <SelectTrigger className="h-7 w-full min-w-0 text-[11px] [&>span]:truncate"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {(["PASSED", "FAILED", "BLOCKED", "SKIPPED"] as const).map((opt) => (
                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Input
                    value={st.notes}
                    onChange={(e) =>
                      setRunnerStates((prev) => ({
                        ...prev,
                        [tc.id]: { ...st, notes: e.target.value },
                      }))
                    }
                    placeholder="Execution notes..."
                    className="h-7 text-xs"
                  />
                  {st.status === "FAILED" && (
                    <Input
                      value={st.errorMessage}
                      onChange={(e) =>
                        setRunnerStates((prev) => ({
                          ...prev,
                          [tc.id]: { ...st, errorMessage: e.target.value },
                        }))
                      }
                      placeholder="Error message or stack snippet for AI diagnosis..."
                      className="h-7 border-destructive/40 font-mono text-xs"
                    />
                  )}
                </div>
              );
            })}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRunnerOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Save QA Execution</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Defect Dialog */}
      <Dialog open={defectDialogOpen} onOpenChange={setDefectDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Log QA Defect</DialogTitle>
            <DialogDescription>Record defect details; EngOps correlates recent commits and AI root cause hints.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDefect} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Project</Label>
                <Select value={defProjectId} onValueChange={setDefProjectId}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {data.projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Severity</Label>
                <Select value={defSeverity} onValueChange={(v) => setDefSeverity(v as QaSeverity)}>
                  <SelectTrigger className="w-full min-w-0 text-xs [&>span]:truncate"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input value={defTitle} onChange={(e) => setDefTitle(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Description</Label>
              <Textarea rows={3} value={defDescription} onChange={(e) => setDefDescription(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Reproduction Steps (Optional)</Label>
              <Textarea rows={2} value={defRepro} onChange={(e) => setDefRepro(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Error / Stack Trace (Optional)</Label>
              <Textarea rows={2} value={defTrace} onChange={(e) => setDefTrace(e.target.value)} className="font-mono" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDefectDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isPending}>Create Defect</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
