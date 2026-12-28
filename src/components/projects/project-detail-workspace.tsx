"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  GitPullRequest,
  Kanban,
  Layers,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import { DocumentationWorkspace } from "@/components/documentation/documentation-workspace";
import {
  InfoTipButton,
  MarkdownDocPreviewBox,
  RepoFileTreeViewer,
} from "@/components/projects/repo-workbench-panels";
import {
  type AccessibleGitHubRepo,
  connectAndSyncAzureDevOpsAction,
  connectAndSyncGitHubRepoAction,
  deleteAzureConnectionAction,
  deleteGitHubRepoAction,
  deleteProjectAction,
  discoverAzureProjectsAction,
  dispatchGitHubWorkflowAction,
  fetchAvailableGitHubReposAction,
  fetchGitHubRepoDetailsAction,
  fetchGitHubRepoFileAction,
  fetchGitHubRepoIntelligenceAction,
  getAzureOAuthUrlAction,
  importGitHubRepoDocsAction,
  indexGitHubRepoAction,
  registerGitHubWebhookAction,
  rerunGitHubWorkflowRunAction,
  searchProjectRepoContextAction,
  syncGitHubRepoAction,
  updateGitHubRepoSettingsAction,
  updateProjectAction,
} from "@/lib/actions/operations";
import {
  createDestinationAction,
  deleteDestinationAction,
} from "@/lib/actions/scheduler";
import { formatRelativeTime } from "@/lib/constants";
import type { ProjectStatus } from "@/lib/domain-types";
import type {
  AzureOAuthStatus,
  DiscoveredAzureProject,
  GitHubRepoDetails,
  GitHubRepoIntelligence,
  GitHubWorkflowDef,
  ProjectDetailResponse,
  RepoSemanticSearchHit,
} from "@/lib/services/operations";
import type { DeliveryChannelType } from "@/lib/services/scheduler";

interface ProjectDetailWorkspaceProps {
  project: ProjectDetailResponse["project"];
  users: { id: string; name: string }[];
  hasGitHubAuth: boolean;
  azureOAuth?: AzureOAuthStatus | null;
  azureDefaults: { defaultOrganization: string; hasEnvPat: boolean };
  canEdit: boolean;
  canManageIntegrations?: boolean;
  canManageRestricted?: boolean;
  initialTab?: string;
}

const VALID_TABS = new Set(["overview", "repositories", "board", "releases", "channels", "documentation"]);

export function ProjectDetailWorkspace({
  project,
  users,
  hasGitHubAuth,
  azureOAuth,
  azureDefaults,
  canEdit,
  canManageIntegrations: canManageIntegrationsProp,
  canManageRestricted = false,
  initialTab,
}: ProjectDetailWorkspaceProps) {
  const canManageIntegrations = canManageIntegrationsProp ?? canEdit;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState(
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "overview",
  );
  const [feedback, setFeedback] = useState<ToastMessage | null>(null);

  // Edit & Delete Project state
  const [editOpen, setEditOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [projCode, setProjCode] = useState(project.code);
  const [projName, setProjName] = useState(project.name);
  const [projDescription, setProjDescription] = useState(project.description ?? "");
  const [projStatus, setProjStatus] = useState<ProjectStatus>(project.status);
  const [projTechStack, setProjTechStack] = useState(project.techStack ?? "");
  const [projOwnerId, setProjOwnerId] = useState(project.ownerId ?? "NONE");

  // Connect GitHub Repo dialog
  const [connectRepoOpen, setConnectRepoOpen] = useState(false);
  const [repoInput, setRepoInput] = useState("");
  const [availableRepos, setAvailableRepos] = useState<AccessibleGitHubRepo[]>([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [deletingRepoId, setDeletingRepoId] = useState<string | null>(null);

  // Repo Actions, Intelligence & Semantic Search state (inline workbench)
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(
    project.repositories[0]?.id ?? null,
  );
  const [workbenchTab, setWorkbenchTab] = useState("files");
  const [loadingWorkbench, setLoadingWorkbench] = useState(false);
  const [inspectRepoDetails, setInspectRepoDetails] = useState<GitHubRepoDetails | null>(null);
  const [inspectIntelligence, setInspectIntelligence] = useState<GitHubRepoIntelligence | null>(null);
  const [symbolFilter, setSymbolFilter] = useState<"KEY" | "ALL">("KEY");
  const [prStateFilter, setPrStateFilter] = useState<"ALL" | "open" | "merged" | "closed">("ALL");
  const [queuedRepoIds, setQueuedRepoIds] = useState<string[]>([]);
  const [updatingRepoSettings, setUpdatingRepoSettings] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);
  const [repoSearchQuery, setRepoSearchQuery] = useState("");
  const [repoSearchHits, setRepoSearchHits] = useState<RepoSemanticSearchHit[] | null>(null);
  const [searchingRepoContext, setSearchingRepoContext] = useState(false);
  const [indexingRepoId, setIndexingRepoId] = useState<string | null>(null);
  const [selectedDocPaths, setSelectedDocPaths] = useState<string[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{ path: string; content: string } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dispatchWf, setDispatchWf] = useState<GitHubWorkflowDef | null>(null);
  const [dispatchBranch, setDispatchBranch] = useState("");
  const [dispatchInputs, setDispatchInputs] = useState<Record<string, string>>({});

  // Azure Board connect / filter state
  const [azureConnectOpen, setAzureConnectOpen] = useState(false);
  const [azOrg, setAzOrg] = useState(
    project.azureConnection?.organization ?? azureDefaults.defaultOrganization,
  );
  const [azPat, setAzPat] = useState("");
  const [discoveredAz, setDiscoveredAz] = useState<DiscoveredAzureProject[]>([]);
  const [azProjectName, setAzProjectName] = useState(
    project.azureConnection?.azureProject ?? "",
  );
  const [discoveringAz, setDiscoveringAz] = useState(false);
  const [deletingAzureOpen, setDeletingAzureOpen] = useState(false);

  const [azViewMode, setAzViewMode] = useState<"table" | "board">("table");
  const [azSearch, setAzSearch] = useState("");
  const [azTypeFilter, setAzTypeFilter] = useState("ALL");
  const [azStateFilter, setAzStateFilter] = useState("ALL");

  // Delivery Channel modal
  const [channelOpen, setChannelOpen] = useState(false);
  const [channelType, setChannelType] = useState<DeliveryChannelType>("EMAIL");
  const [channelName, setChannelName] = useState("");
  const [channelWebhookUrl, setChannelWebhookUrl] = useState("");
  const [channelEmails, setChannelEmails] = useState("");
  const [channelCcEmails, setChannelCcEmails] = useState("");

  const allRuns = useMemo(
    () =>
      project.repositories.flatMap((repo) =>
        repo.workflowRuns.map((run) => ({
          ...run,
          repoFullName: repo.fullName,
          repoId: repo.id,
        })),
      ),
    [project.repositories],
  );

  const allPrs = useMemo(
    () =>
      project.repositories.flatMap((repo) =>
        repo.pullRequests.map((pr) => ({
          ...pr,
          repoFullName: repo.fullName,
        })),
      ),
    [project.repositories],
  );

  const azTypes = useMemo(
    () => Array.from(new Set(project.azureWorkItems.map((w) => w.workItemType))).sort(),
    [project.azureWorkItems],
  );
  const azStates = useMemo(
    () => Array.from(new Set(project.azureWorkItems.map((w) => w.state))).sort(),
    [project.azureWorkItems],
  );

  const filteredWorkItems = useMemo(() => {
    const q = azSearch.trim().toLowerCase();
    return project.azureWorkItems.filter((item) => {
      if (azTypeFilter !== "ALL" && item.workItemType !== azTypeFilter) return false;
      if (azStateFilter !== "ALL" && item.state !== azStateFilter) return false;
      if (q) {
        const hay = `${item.externalId} ${item.title} ${item.assignedTo ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [project.azureWorkItems, azSearch, azTypeFilter, azStateFilter]);

  const boardColumns = useMemo(() => {
    const cols = new Map<string, typeof filteredWorkItems>();
    for (const item of filteredWorkItems) {
      const list = cols.get(item.state) ?? [];
      list.push(item);
      cols.set(item.state, list);
    }
    return Array.from(cols.entries());
  }, [filteredWorkItems]);

  async function handleLoadAvailableRepos() {
    setLoadingAvailable(true);
    const res = await fetchAvailableGitHubReposAction();
    setLoadingAvailable(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setAvailableRepos(res.repos);
  }

  function handleSaveProjectEdit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateProjectAction(project.id, {
        code: projCode,
        name: projName,
        description: projDescription || null,
        status: projStatus,
        techStack: projTechStack || null,
        ownerId: projOwnerId === "NONE" ? null : projOwnerId,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setEditOpen(false);
      setFeedback({ type: "success", message: "Project updated." });
      router.refresh();
    });
  }

  function handleDeleteProject() {
    startTransition(async () => {
      const res = await deleteProjectAction(project.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        setDeleteProjectOpen(false);
        return;
      }
      router.push("/projects");
    });
  }

  function handleConnectRepo(targetRepo?: string) {
    const value = (targetRepo ?? repoInput).trim();
    if (!value) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: value,
        projectId: project.id,
        importReadmeToDocs: false,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRepoInput("");
      setConnectRepoOpen(false);
      setFeedback({
        type: "success",
        message: `Connected ${res.fullName} (${res.runsCount} runs, ${res.prsCount} PRs). Code indexing is running in the background.`,
      });
      router.refresh();
    });
  }

  function handleSyncRepo(repoId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await syncGitHubRepoAction(repoId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Synced ${res.fullName} (${res.runsCount} runs, ${res.prsCount} PRs).`,
      });
      router.refresh();
    });
  }

  const selectedRepo = useMemo(
    () =>
      project.repositories.find((r) => r.id === selectedRepoId) ??
      project.repositories[0] ??
      null,
    [project.repositories, selectedRepoId],
  );

  useEffect(() => {
    if (activeTab !== "repositories" || !selectedRepo) return;
    if (inspectRepoDetails?.repository.id === selectedRepo.id) return;

    let cancelled = false;
    async function loadWorkbench() {
      if (!selectedRepo) return;
      setLoadingWorkbench(true);
      try {
        const [detailsRes, intelRes] = await Promise.all([
          fetchGitHubRepoDetailsAction(selectedRepo.id),
          fetchGitHubRepoIntelligenceAction(selectedRepo.id),
        ]);
        if (cancelled) return;
        if (detailsRes.ok) {
          setInspectRepoDetails(detailsRes.details);
          setDispatchBranch(detailsRes.details.repository.defaultBranch);
        } else {
          setInspectRepoDetails(null);
        }
        setInspectIntelligence(intelRes.ok ? intelRes.intelligence : null);
        setSelectedDocPaths([]);
        setPreviewDoc(null);
        setDispatchWf(null);
      } finally {
        if (!cancelled) setLoadingWorkbench(false);
      }
    }
    void loadWorkbench();
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedRepo, inspectRepoDetails?.repository.id]);

  const hasIndexingInFlight =
    queuedRepoIds.length > 0 ||
    project.repositories.some((r) => r.indexingStatus === "INDEXING") ||
    inspectIntelligence?.repository.indexingStatus === "INDEXING";

  useEffect(() => {
    if (!hasIndexingInFlight) return;
    const timer = setInterval(() => {
      router.refresh();
      if (selectedRepo?.id) {
        void fetchGitHubRepoIntelligenceAction(selectedRepo.id).then((intelRes) => {
          if (intelRes.ok) {
            setInspectIntelligence(intelRes.intelligence);
            if (intelRes.intelligence.repository.indexingStatus !== "INDEXING") {
              setQueuedRepoIds((prev) =>
                prev.filter((id) => id !== intelRes.intelligence.repository.id),
              );
            }
          }
        });
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [hasIndexingInFlight, router, selectedRepo?.id]);

  async function refreshWorkbench(repoId: string) {
    setLoadingWorkbench(true);
    try {
      const [detailsRes, intelRes] = await Promise.all([
        fetchGitHubRepoDetailsAction(repoId),
        fetchGitHubRepoIntelligenceAction(repoId),
      ]);
      if (detailsRes.ok) {
        setInspectRepoDetails(detailsRes.details);
        setDispatchBranch(detailsRes.details.repository.defaultBranch);
      }
      setInspectIntelligence(intelRes.ok ? intelRes.intelligence : null);
    } finally {
      setLoadingWorkbench(false);
    }
  }

  function handleInspectRepo(repoId: string) {
    setSelectedRepoId(repoId);
    setInspectRepoDetails(null);
    void refreshWorkbench(repoId);
  }

  async function handleDocSyncModeChange(
    repoId: string,
    docSyncMode: "READ_ONLY" | "LOCAL_ONLY" | "PR_BASED" | "RESTRICTED",
  ) {
    setFeedback(null);
    setUpdatingRepoSettings(true);
    try {
      const res = await updateGitHubRepoSettingsAction(repoId, docSyncMode);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Doc sync mode updated to ${res.docSyncMode} for ${res.fullName}.`,
      });
      await refreshWorkbench(repoId);
      router.refresh();
    } finally {
      setUpdatingRepoSettings(false);
    }
  }

  async function handleRegisterWebhook(repoId: string) {
    setFeedback(null);
    setRegisteringWebhook(true);
    try {
      const res = await registerGitHubWebhookAction(repoId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Auto-Sync active (${res.webhookUrl}).`,
      });
      await refreshWorkbench(repoId);
      router.refresh();
    } finally {
      setRegisteringWebhook(false);
    }
  }

  async function handleIndexRepo(repoId: string, mode: "full" | "incremental") {
    setFeedback(null);
    setIndexingRepoId(repoId);
    try {
      const res = await indexGitHubRepoAction(repoId, mode, true);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      if (res.queued) {
        setQueuedRepoIds((prev) => (prev.includes(repoId) ? prev : [...prev, repoId]));
        setFeedback({
          type: "success",
          message: `Indexing ${res.fullName} in the background. You can keep using the hub while it finishes.`,
        });
      } else {
        setFeedback({
          type: "success",
          message: `Indexed ${res.fullName} (${res.filesProcessed} files, ${res.embeddedChunks} chunks).`,
        });
      }
      if (selectedRepo?.id === repoId) {
        void refreshWorkbench(repoId);
      }
      router.refresh();
    } finally {
      setIndexingRepoId(null);
    }
  }

  async function handleSearchProjectContext(e: React.FormEvent) {
    e.preventDefault();
    if (!repoSearchQuery.trim()) return;
    setSearchingRepoContext(true);
    try {
      const res = await searchProjectRepoContextAction(project.id, repoSearchQuery.trim());
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRepoSearchHits(res.hits);
    } finally {
      setSearchingRepoContext(false);
    }
  }

  async function handlePreviewRepoDoc(repoId: string, filePath: string) {
    setLoadingPreview(true);
    const res = await fetchGitHubRepoFileAction(repoId, filePath);
    setLoadingPreview(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setPreviewDoc(res.file);
  }

  function handleImportRepoDocs(repoId: string) {
    if (selectedDocPaths.length === 0) {
      setFeedback({ type: "error", message: "Select at least one markdown file to import." });
      return;
    }
    startTransition(async () => {
      const res = await importGitHubRepoDocsAction(repoId, selectedDocPaths);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({
        type: "success",
        message: `Imported ${res.importedCount} selected document(s) into ${project.code}.`,
      });
      setSelectedDocPaths([]);
      router.refresh();
    });
  }

  function handleDispatchWorkflow() {
    if (!inspectRepoDetails || !dispatchWf) return;
    startTransition(async () => {
      const res = await dispatchGitHubWorkflowAction(
        inspectRepoDetails.repository.id,
        dispatchWf.id,
        dispatchBranch || inspectRepoDetails.repository.defaultBranch,
        dispatchInputs,
      );
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setDispatchWf(null);
      setFeedback({
        type: "success",
        message: `Dispatched ${dispatchWf.name} on ${dispatchBranch}.`,
      });
      router.refresh();
    });
  }

  function handleRerun(repoId: string, githubRunId: string) {
    startTransition(async () => {
      const res = await rerunGitHubWorkflowRunAction(repoId, githubRunId, false);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Re-run requested for #${githubRunId}.` });
      router.refresh();
    });
  }

  function handleRemoveRepo() {
    if (!deletingRepoId) return;
    startTransition(async () => {
      const res = await deleteGitHubRepoAction(deletingRepoId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
      } else {
        setFeedback({ type: "success", message: "Repository disconnected from project." });
      }
      setDeletingRepoId(null);
      router.refresh();
    });
  }

  async function handleDiscoverAzure() {
    if (!azOrg.trim()) return;
    setDiscoveringAz(true);
    const res = await discoverAzureProjectsAction({
      organization: azOrg.trim(),
      pat: azPat.trim() || null,
    });
    setDiscoveringAz(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setDiscoveredAz(res.projects);
    if (res.projects.length > 0 && !azProjectName) {
      setAzProjectName(res.projects[0].name);
    }
  }

  function handleConnectAzure(explicitProjectName?: string) {
    const targetProject = (explicitProjectName ?? azProjectName).trim();
    if (!azOrg.trim() || !targetProject) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await connectAndSyncAzureDevOpsAction({
        projectId: project.id,
        organization: azOrg.trim(),
        azureProject: targetProject,
        pat: azPat.trim() || null,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAzureConnectOpen(false);
      setFeedback({
        type: "success",
        message: `Synced ${res.syncedCount} work item(s) from ${azOrg.trim()}/${targetProject}.`,
      });
      router.refresh();
    });
  }

  function handleDisconnectAzure() {
    if (!project.azureConnection) return;
    const connId = project.azureConnection.id;
    startTransition(async () => {
      const res = await deleteAzureConnectionAction(connId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
      } else {
        setFeedback({
          type: "success",
          message: "Azure DevOps board unlinked and its work items removed.",
        });
      }
      setDeletingAzureOpen(false);
      router.refresh();
    });
  }

  function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!channelName.trim()) return;
    const emails = channelEmails
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ccEmails = channelCcEmails
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await createDestinationAction({
        name: channelName.trim(),
        channelType,
        projectId: project.id,
        isActive: true,
        teamsWebhookUrl:
          channelType === "MICROSOFT_TEAMS" ? channelWebhookUrl.trim() || null : null,
        emailRecipients: channelType === "EMAIL" ? emails : [],
        ccRecipients: channelType === "EMAIL" ? ccEmails : [],
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to create channel." });
        return;
      }
      setChannelOpen(false);
      setChannelName("");
      setChannelWebhookUrl("");
      setChannelEmails("");
      setChannelCcEmails("");
      setFeedback({ type: "success", message: "Channel added to project." });
      router.refresh();
    });
  }

  function handleDeleteChannel(destId: string) {
    startTransition(async () => {
      const res = await deleteDestinationAction(destId);
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to remove channel." });
      } else {
        setFeedback({ type: "success", message: "Channel removed." });
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <FloatingToast toast={feedback} onDismiss={() => setFeedback(null)} />

      <MetricStrip
        items={[
          { label: "GitHub Repos", value: project.repositories.length },
          { label: "Azure Work Items", value: project.azureWorkItems.length },
          { label: "Releases", value: project.projectReleases.length },
          { label: "Channels", value: project.destinations.length },
        ]}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="repositories">Repositories &amp; Actions</TabsTrigger>
          <TabsTrigger value="board">Azure Board</TabsTrigger>
          <TabsTrigger value="releases">Release Notes</TabsTrigger>
          <TabsTrigger value="channels">Channels &amp; Emails</TabsTrigger>
          <TabsTrigger value="documentation">Documentation</TabsTrigger>
        </TabsList>

        {/* TAB 1: Overview */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">Project Profile</h3>
                  <Badge variant="outline">{project.status}</Badge>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                      <Pencil className="mr-1.5 h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleteProjectOpen(true)}
                    >
                      <Trash2 className="mr-1.5 h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                )}
              </div>
              <div className="divide-y divide-border/70 rounded-lg border border-border bg-card text-xs">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">Owner</span>
                  <span className="font-medium">{project.owner?.name ?? "Unassigned"}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">Tech Stack</span>
                  <span className="font-medium">{project.techStack || "Not specified"}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">Azure DevOps</span>
                  <span className="font-medium">
                    {project.azureConnection
                      ? `${project.azureConnection.organization}/${project.azureConnection.azureProject}`
                      : "Not linked"}
                  </span>
                </div>
                {project.description && (
                  <div className="px-4 py-3 text-muted-foreground">{project.description}</div>
                )}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Project Documents</h3>
                <Button variant="link" size="sm" onClick={() => setActiveTab("documentation")}>
                  Open project docs
                </Button>
              </div>
              {project.documents.length === 0 ? (
                <EmptySection
                  icon={BookOpen}
                  title="No documents synced yet"
                  description="Sync a GitHub repository README or docs folder to store project architecture knowledge."
                />
              ) : (
                <HairlineList>
                  {project.documents.slice(0, 6).map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{doc.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {doc.category} · v{doc.version}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatRelativeTime(doc.updatedAt)}
                      </span>
                    </div>
                  ))}
                </HairlineList>
              )}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="documentation" className="space-y-6">
          <DocumentationWorkspace
            documents={project.documents}
            projects={[{ id: project.id, code: project.code, name: project.name }]}
            canEdit={canEdit}
            projectScopeId={project.id}
          />
        </TabsContent>

        {/* TAB 2: Repositories & Actions */}
        <TabsContent value="repositories" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Connected repositories and 4-layer code intelligence for {project.name}.
            </p>
            {canManageIntegrations && (
              <Button size="sm" onClick={() => setConnectRepoOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Connect Repository
              </Button>
            )}
          </div>

          {project.repositories.length === 0 ? (
            <EmptySection
              icon={GitBranch}
              title="No GitHub repositories linked"
              description="Connect one or more repositories (e.g. backend and frontend) inside this project."
              action={
                canManageIntegrations ? (
                  <Button size="sm" onClick={() => setConnectRepoOpen(true)}>
                    Connect Repository
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <HairlineList>
                {project.repositories.map((repo) => {
                  const isActiveRepo = selectedRepo?.id === repo.id;
                  const isRepoIndexing =
                    repo.indexingStatus === "INDEXING" ||
                    queuedRepoIds.includes(repo.id);
                  return (
                    <div
                      key={repo.id}
                      className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                        isActiveRepo ? "bg-muted/35" : "hover:bg-muted/20"
                      }`}
                    >
                      <div
                        className="min-w-0 flex-1 cursor-pointer space-y-1"
                        onClick={() => handleInspectRepo(repo.id)}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                            {repo.fullName}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {repo.defaultBranch}
                          </Badge>
                          {repo.language && (
                            <Badge variant="secondary" className="text-[10px]">
                              {repo.language}
                            </Badge>
                          )}
                          {repo.githubWebhookId && (
                            <Badge
                              variant="outline"
                              className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                            >
                              Auto-Sync On
                            </Badge>
                          )}
                          {isRepoIndexing ? (
                            <Badge
                              variant="outline"
                              className="border-status-warning/30 bg-status-warning/10 text-[10px] text-status-warning"
                            >
                              <Loader2 className="mr-1 h-2.5 w-2.5 animate-spin" />
                              Indexing in background
                            </Badge>
                          ) : repo.indexedCommitSha ? (
                            <Badge
                              variant="outline"
                              className="border-status-success/30 bg-status-success/10 font-mono text-[10px] text-status-success"
                            >
                              Indexed @ {repo.indexedCommitSha.slice(0, 7)}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                              Not indexed
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {repo._count.workflowRuns} runs · {repo.openPrCount} open PRs
                          {typeof repo._count.indexedFiles === "number" && repo._count.indexedFiles > 0
                            ? ` · ${repo._count.indexedFiles} files · ${repo._count.codeSymbols ?? 0} code items`
                            : ""}
                          {repo.lastSyncedAt ? ` · synced ${formatRelativeTime(repo.lastSyncedAt)}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant={isActiveRepo ? "default" : "outline"}
                          onClick={() => handleInspectRepo(repo.id)}
                        >
                          <Eye className="mr-1 h-3 w-3" />
                          {isActiveRepo ? "Viewing" : "View"}
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/projects/${project.id}/repos/${repo.id}`}>
                            Open Workspace
                          </Link>
                        </Button>
                        {canManageIntegrations && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending || indexingRepoId === repo.id || isRepoIndexing}
                              onClick={() =>
                                void handleIndexRepo(
                                  repo.id,
                                  repo.indexedCommitSha ? "incremental" : "full",
                                )
                              }
                            >
                              {indexingRepoId === repo.id || isRepoIndexing ? (
                                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                              ) : (
                                <Layers className="mr-1 h-3 w-3" />
                              )}
                              {isRepoIndexing ? "Indexing..." : "Index"}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleSyncRepo(repo.id)}
                            >
                              <RefreshCw className="mr-1 h-3 w-3" />
                              Sync
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 w-8 border-destructive/30 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setDeletingRepoId(repo.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </HairlineList>

              {/* Inline Repository Workbench */}
              {selectedRepo && (
                <div className="space-y-4 rounded-[10px] border border-border bg-card p-4">
                  <div className="flex flex-col gap-3 border-b border-border pb-3.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={selectedRepo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-foreground hover:underline"
                        >
                          {selectedRepo.fullName}
                          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                        </a>
                        <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" asChild>
                          <Link href={`/projects/${project.id}/repos/${selectedRepo.id}`}>
                            Full Workspace →
                          </Link>
                        </Button>
                        {inspectIntelligence?.freshness.indexedCommitSha ? (
                          <Badge
                            variant="outline"
                            className={
                              inspectIntelligence.freshness.isUpToDate
                                ? "border-status-success/30 bg-status-success/10 font-mono text-[10px] text-status-success"
                                : "border-status-warning/30 bg-status-warning/10 font-mono text-[10px] text-status-warning"
                            }
                          >
                            {inspectIntelligence.freshness.isUpToDate
                              ? `Fresh (${inspectIntelligence.freshness.indexedCommitSha.slice(0, 7)})`
                              : `Stale (${inspectIntelligence.freshness.indexedCommitSha.slice(0, 7)} vs ${
                                  inspectIntelligence.freshness.remoteHeadSha?.slice(0, 7) ?? "HEAD"
                                })`}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Not indexed
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Browse repository files, code structure, documentation health, PRs, issues, and CI runs.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <div className="w-48 min-w-0">
                          <Select
                            value={selectedRepo.docSyncMode ?? "READ_ONLY"}
                            disabled={
                              !canManageIntegrations ||
                              updatingRepoSettings ||
                              (selectedRepo.docSyncMode === "RESTRICTED" && !canManageRestricted)
                            }
                            onValueChange={(v) =>
                              void handleDocSyncModeChange(
                                selectedRepo.id,
                                v as "READ_ONLY" | "LOCAL_ONLY" | "PR_BASED" | "RESTRICTED",
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                              <SelectValue placeholder="Doc Handling" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="READ_ONLY">Import to Hub only</SelectItem>
                              <SelectItem value="LOCAL_ONLY">Sync with Hub</SelectItem>
                              <SelectItem value="PR_BASED">Open GitHub PR on edit</SelectItem>
                              <SelectItem value="RESTRICTED" disabled={!canManageRestricted}>
                                Admin-locked docs{!canManageRestricted ? " (Admin)" : ""}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <InfoTipButton
                          title="Documentation Handling Mode"
                          description="Controls how repository Markdown docs behave in EngOps Hub: Import only keeps a read-only copy, Sync with Hub updates from pushes, PR-based opens a GitHub PR when edited, and Admin-locked prevents non-admins from changing it."
                        />
                      </div>

                      {canManageIntegrations && (
                        <>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={registeringWebhook}
                              onClick={() => void handleRegisterWebhook(selectedRepo.id)}
                            >
                              {registeringWebhook ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Webhook className="mr-1.5 h-3.5 w-3.5" />
                              )}
                              {selectedRepo.githubWebhookId ? "Refresh Auto-Sync" : "Enable Auto-Sync"}
                            </Button>
                            <InfoTipButton
                              title="GitHub Push Auto-Sync"
                              description="Attaches a GitHub webhook so code search, PRs, and CI runs stay updated automatically on every push. Only works from your deployed backend URL (not localhost)."
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              indexingRepoId === selectedRepo.id ||
                              selectedRepo.indexingStatus === "INDEXING" ||
                              queuedRepoIds.includes(selectedRepo.id)
                            }
                            onClick={() => void handleIndexRepo(selectedRepo.id, "full")}
                          >
                            {indexingRepoId === selectedRepo.id ||
                            selectedRepo.indexingStatus === "INDEXING" ||
                            queuedRepoIds.includes(selectedRepo.id) ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Layers className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {selectedRepo.indexingStatus === "INDEXING" ||
                            queuedRepoIds.includes(selectedRepo.id)
                              ? "Indexing..."
                              : "Full Re-index"}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {loadingWorkbench ? (
                    <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading repository details...
                    </div>
                  ) : (
                    <Tabs value={workbenchTab} onValueChange={setWorkbenchTab} className="space-y-4">
                      <TabsList className="flex-wrap">
                        <TabsTrigger value="files">Files</TabsTrigger>
                        <TabsTrigger value="code">Code &amp; Endpoints</TabsTrigger>
                        <TabsTrigger value="docs">Docs Health</TabsTrigger>
                        <TabsTrigger value="git">Branches, PRs &amp; Issues</TabsTrigger>
                        <TabsTrigger value="actions">Actions</TabsTrigger>
                      </TabsList>

                      {/* Sub-tab 1: GitHub-style Folder Tree & File Viewer */}
                      <TabsContent value="files" className="space-y-3">
                        {!inspectIntelligence || inspectIntelligence.files.length === 0 ? (
                          <p className="rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                            {selectedRepo.indexingStatus === "INDEXING" ||
                            queuedRepoIds.includes(selectedRepo.id)
                              ? "Repository indexing is running in the background. Folder tree will appear automatically once complete."
                              : "No indexed files yet. Click Index on this repository to browse its folder tree."}
                          </p>
                        ) : (
                          <RepoFileTreeViewer
                            repositoryId={selectedRepo.id}
                            files={inspectIntelligence.files}
                            onError={(msg) => setFeedback({ type: "error", message: msg })}
                          />
                        )}
                      </TabsContent>

                      {/* Sub-tab 2: Code Items, API Endpoints & Test Links */}
                      <TabsContent value="code" className="space-y-4">
                        {!inspectIntelligence ? (
                          <p className="rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                            Index this repository to explore its API endpoints, functions, classes, database models, and test coverage links.
                          </p>
                        ) : (
                          <>
                            <MetricStrip
                              items={[
                                { label: "Files Indexed", value: inspectIntelligence.summary.totalFiles },
                                { label: "Code Items", value: inspectIntelligence.summary.symbolsCount },
                                { label: "API Endpoints", value: inspectIntelligence.summary.routesCount },
                                { label: "Test Links", value: inspectIntelligence.summary.testMappingsCount },
                                { label: "Search Chunks", value: inspectIntelligence.summary.embeddedChunksCount },
                              ]}
                            />

                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <Code2 className="h-3.5 w-3.5 text-muted-foreground" />
                                  <p className="text-xs font-semibold text-foreground">
                                    Code Structure &amp; API Endpoints
                                  </p>
                                  <InfoTipButton
                                    title="What are Code Items?"
                                    description="Code analysis reads your source files using a syntax parser (AST) to list every function, React component, class, database model, and API endpoint (NestJS or Next.js route). Frontend-only repos normally have 0 API endpoints."
                                  />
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
                                const visibleSymbols = inspectIntelligence.symbols
                                  .filter((s) =>
                                    symbolFilter === "KEY"
                                      ? s.kind === "ROUTE" || s.kind === "MODEL"
                                      : true,
                                  )
                                  .slice(0, 60);
                                return visibleSymbols.length === 0 ? (
                                  <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                                    {symbolFilter === "KEY"
                                      ? "No backend API endpoints or Prisma models found in this repo. Switch to All Code Items to view functions, components, and classes."
                                      : "No code items found yet."}
                                  </p>
                                ) : (
                                  <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                                    {visibleSymbols.map((sym) => (
                                      <div
                                        key={sym.id}
                                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                                      >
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

                            {inspectIntelligence.testMappings.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-status-success" />
                                  Test-to-Source Coverage Map ({inspectIntelligence.testMappings.length})
                                </p>
                                <div className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border">
                                  {inspectIntelligence.testMappings.slice(0, 35).map((m, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between gap-2 px-3 py-1.5 font-mono text-[11px]"
                                    >
                                      <span className="truncate text-foreground">{m.testFile}</span>
                                      <span className="shrink-0 text-muted-foreground">
                                        → {m.targetFile ?? "unmapped"}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </TabsContent>

                      {/* Sub-tab 3: Layer 3 Docs Health & Markdown Import */}
                      <TabsContent value="docs" className="space-y-4">
                        {inspectIntelligence &&
                          (inspectIntelligence.summary.outdatedDocsCount > 0 ||
                            inspectIntelligence.summary.brokenLinksCount > 0) && (
                            <div className="flex flex-wrap items-center gap-2 rounded-md border border-status-warning/30 bg-status-warning/10 px-3 py-2 text-xs text-status-warning">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {inspectIntelligence.summary.outdatedDocsCount} outdated doc section(s) ·{" "}
                                {inspectIntelligence.summary.brokenLinksCount} broken internal link(s)
                              </span>
                            </div>
                          )}

                        {inspectIntelligence && inspectIntelligence.docSections.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                              Indexed Documentation Sections ({inspectIntelligence.docSections.length})
                            </p>
                            <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border">
                              {inspectIntelligence.docSections.slice(0, 40).map((sec) => (
                                <div
                                  key={sec.id}
                                  className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-foreground">
                                      {"#".repeat(Math.min(4, Math.max(1, sec.level)))} {sec.heading}
                                    </p>
                                    <p className="truncate font-mono text-[10px] text-muted-foreground">
                                      {sec.filePath}:{sec.startLine}-{sec.endLine}
                                      {sec.linkedPaths.length > 0
                                        ? ` · links ${sec.linkedPaths.slice(0, 2).join(", ")}`
                                        : ""}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    {sec.isOutdated && (
                                      <Badge
                                        variant="outline"
                                        className="border-status-warning/40 text-[10px] text-status-warning"
                                      >
                                        Outdated
                                      </Badge>
                                    )}
                                    {sec.brokenLinks.length > 0 && (
                                      <Badge variant="destructive" className="text-[10px]">
                                        {sec.brokenLinks.length} broken link(s)
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {inspectRepoDetails && (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-muted-foreground">
                                {inspectRepoDetails.docFiles.length} markdown file(s) discovered
                              </span>
                              {canManageIntegrations && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isPending || selectedDocPaths.length === 0}
                                  onClick={() => handleImportRepoDocs(inspectRepoDetails.repository.id)}
                                >
                                  Import Selected ({selectedDocPaths.length})
                                </Button>
                              )}
                            </div>

                            {inspectRepoDetails.docFiles.length === 0 ? (
                              <p className="rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                                No markdown files discovered in this repository.
                              </p>
                            ) : (
                              <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                                {inspectRepoDetails.docFiles.map((doc) => {
                                  const checked = selectedDocPaths.includes(doc.path);
                                  return (
                                    <div
                                      key={doc.path}
                                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                                    >
                                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                        {canManageIntegrations && (
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() =>
                                              setSelectedDocPaths((prev) =>
                                                checked
                                                  ? prev.filter((p) => p !== doc.path)
                                                  : [...prev, doc.path],
                                              )
                                            }
                                          />
                                        )}
                                        <span className="truncate font-mono">{doc.path}</span>
                                      </label>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2.5 text-[11px]"
                                        disabled={loadingPreview}
                                        onClick={() =>
                                          handlePreviewRepoDoc(inspectRepoDetails.repository.id, doc.path)
                                        }
                                      >
                                        <Eye className="mr-1 h-3 w-3" />
                                        Preview
                                      </Button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {previewDoc && (
                              <MarkdownDocPreviewBox
                                path={previewDoc.path}
                                content={previewDoc.content}
                                onClose={() => setPreviewDoc(null)}
                              />
                            )}
                          </div>
                        )}
                      </TabsContent>

                      {/* Sub-tab 4: Branches, Tags, Issues & PR Changed Files */}
                      <TabsContent value="git" className="space-y-4 text-xs">
                        {inspectIntelligence && (
                          <>
                            <div className="space-y-1.5">
                              <p className="font-semibold text-foreground">
                                Branches ({inspectIntelligence.branches.length}) &amp; Tags ({inspectIntelligence.tags.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {inspectIntelligence.branches.map((b) => (
                                  <Badge
                                    key={b.id}
                                    variant={b.isDefault ? "default" : "outline"}
                                    className="font-mono text-[10px]"
                                  >
                                    {b.name}
                                    {b.isProtected ? " [protected]" : ""}
                                    {b.commitSha ? ` · ${b.commitSha.slice(0, 7)}` : ""}
                                  </Badge>
                                ))}
                                {inspectIntelligence.tags.slice(0, 14).map((t) => (
                                  <Badge key={t.id} variant="secondary" className="font-mono text-[10px]">
                                    tag: {t.name}
                                  </Badge>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <p className="font-semibold text-foreground">
                                GitHub Issues ({inspectIntelligence.issues.length})
                              </p>
                              {inspectIntelligence.issues.length === 0 ? (
                                <p className="rounded-md border border-dashed border-border px-3 py-3 text-muted-foreground">
                                  No GitHub issues synced for this repository.
                                </p>
                              ) : (
                                <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-md border border-border">
                                  {inspectIntelligence.issues.map((iss) => (
                                    <div key={iss.id} className="flex items-center justify-between gap-2 px-3 py-2">
                                      <div className="min-w-0 space-y-0.5">
                                        <a
                                          href={iss.htmlUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="block truncate font-medium hover:underline"
                                        >
                                          #{iss.issueNumber} {iss.title}
                                        </a>
                                        <p className="text-[11px] text-muted-foreground">
                                          {iss.author ? `@${iss.author}` : "Unknown author"} · {iss.commentsCount} comment(s)
                                        </p>
                                      </div>
                                      <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                                        {iss.state}
                                      </Badge>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </>
                        )}

                        {selectedRepo.pullRequests.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-foreground">
                                Pull Requests &amp; Changed Files ({selectedRepo.pullRequests.length})
                              </p>
                              <div className="flex items-center gap-1">
                                {(["ALL", "open", "merged", "closed"] as const).map((st) => (
                                  <Button
                                    key={st}
                                    size="sm"
                                    variant={prStateFilter === st ? "default" : "outline"}
                                    className="h-6 px-2 text-[10px] uppercase"
                                    onClick={() => setPrStateFilter(st)}
                                  >
                                    {st}
                                  </Button>
                                ))}
                              </div>
                            </div>
                            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
                              {selectedRepo.pullRequests
                                .filter((pr) =>
                                  prStateFilter === "ALL" ? true : pr.state.toLowerCase() === prStateFilter,
                                )
                                .map((pr) => (
                                  <div key={pr.id} className="space-y-1.5 px-3 py-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <a
                                        href={pr.htmlUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex min-w-0 items-center gap-1.5 font-medium hover:underline"
                                      >
                                        <GitPullRequest className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                        <span className="truncate">
                                          #{pr.prNumber} {pr.title}
                                        </span>
                                      </a>
                                      <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                                        {pr.state}
                                      </Badge>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">
                                      {pr.sourceBranch} → {pr.targetBranch}
                                      {typeof pr.changedFilesCount === "number"
                                        ? ` · ${pr.changedFilesCount} changed file(s)`
                                        : ""}
                                      {typeof pr.reviewCommentsCount === "number" && pr.reviewCommentsCount > 0
                                        ? ` · ${pr.reviewCommentsCount} review comment(s)`
                                        : ""}
                                    </p>
                                    {pr.changedFiles && pr.changedFiles.length > 0 && (
                                      <div className="flex flex-wrap gap-1 pt-0.5">
                                        {pr.changedFiles.slice(0, 6).map((filePath) => (
                                          <span
                                            key={filePath}
                                            className="rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                                          >
                                            {filePath}
                                          </span>
                                        ))}
                                        {pr.changedFiles.length > 6 && (
                                          <span className="px-1 text-[10px] text-muted-foreground">
                                            +{pr.changedFiles.length - 6} more
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </TabsContent>

                      {/* Sub-tab 5: Workflows & CI Runs */}
                      <TabsContent value="actions" className="space-y-4 text-xs">
                        {inspectRepoDetails && (
                          <div className="space-y-3">
                            {inspectRepoDetails.workflows.length === 0 ? (
                              <p className="rounded-md border border-dashed border-border px-3 py-4 text-muted-foreground">
                                No GitHub Actions workflows found in this repository.
                              </p>
                            ) : (
                              <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                                {inspectRepoDetails.workflows.map((wf) => (
                                  <div key={wf.id} className="flex items-center justify-between px-3 py-2.5">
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
                                          for (const inp of wf.inputs) {
                                            if (inp.default) init[inp.name] = inp.default;
                                          }
                                          setDispatchInputs(init);
                                        }}
                                      >
                                        <Play className="mr-1 h-3 w-3" />
                                        Dispatch
                                      </Button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {canManageIntegrations && dispatchWf && (
                              <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3.5">
                                <p className="font-semibold">Run {dispatchWf.name}</p>
                                <div className="space-y-1.5">
                                  <Label className="text-xs">Branch / Ref</Label>
                                  <Select value={dispatchBranch} onValueChange={setDispatchBranch}>
                                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {inspectRepoDetails.branches.map((b) => (
                                        <SelectItem key={b} value={b}>
                                          {b}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                {dispatchWf.inputs.map((inp) => (
                                  <div key={inp.name} className="space-y-1">
                                    <Label className="text-xs">{inp.name}</Label>
                                    <Input
                                      value={dispatchInputs[inp.name] ?? ""}
                                      onChange={(e) =>
                                        setDispatchInputs((prev) => ({
                                          ...prev,
                                          [inp.name]: e.target.value,
                                        }))
                                      }
                                      placeholder={inp.description ?? ""}
                                    />
                                  </div>
                                ))}
                                <div className="flex justify-end gap-2">
                                  <Button size="sm" variant="outline" onClick={() => setDispatchWf(null)}>
                                    Cancel
                                  </Button>
                                  <Button size="sm" disabled={isPending} onClick={handleDispatchWorkflow}>
                                    Trigger Workflow
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {selectedRepo.workflowRuns.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="font-semibold text-foreground">
                              Recent Runs ({selectedRepo.workflowRuns.length})
                            </p>
                            <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border">
                              {selectedRepo.workflowRuns.map((run) => (
                                <div key={run.id} className="flex items-center justify-between gap-3 px-3 py-2">
                                  <div className="min-w-0">
                                    <a
                                      href={run.htmlUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-medium hover:underline"
                                    >
                                      {run.name} {run.runNumber ? `#${run.runNumber}` : ""}
                                    </a>
                                    <p className="text-[11px] text-muted-foreground">
                                      {run.branch ?? "branch"} · {run.conclusion ?? run.status}
                                    </p>
                                  </div>
                                  {canManageIntegrations && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={isPending}
                                      onClick={() => handleRerun(selectedRepo.id, run.githubRunId)}
                                    >
                                      <RotateCcw className="mr-1 h-3 w-3" />
                                      Re-run
                                    </Button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </TabsContent>
                    </Tabs>
                  )}
                </div>
              )}
            </>
          )}

          {project.repositories.length > 0 && (
            <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-brand-text" />
                  <h4 className="text-xs font-semibold text-foreground">
                    Smart Code &amp; Docs Search
                  </h4>
                  <InfoTipButton
                    title="How Smart Search Works"
                    description="Uses AI meaning-based search (pgvector) plus code structure links to find relevant source files, API endpoints, tests, and documentation across all repositories in this project—helpful for onboarding, QA test planning, and impact checks."
                  />
                </div>
                {repoSearchHits && (
                  <button
                    type="button"
                    onClick={() => setRepoSearchHits(null)}
                    className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Clear results
                  </button>
                )}
              </div>

              <form onSubmit={(e) => void handleSearchProjectContext(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={repoSearchQuery}
                    onChange={(e) => setRepoSearchQuery(e.target.value)}
                    placeholder="Ask or search e.g. 'authentication JWT guard', 'webhook signature', 'Prisma User model'..."
                    className="h-8.5 pl-8 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" disabled={searchingRepoContext || !repoSearchQuery.trim()}>
                  {searchingRepoContext ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Search
                </Button>
              </form>

              {repoSearchHits && (
                repoSearchHits.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No indexed matches found yet. Click <strong>Index</strong> on a connected repository above first.
                  </p>
                ) : (
                  <HairlineList>
                    {repoSearchHits.map((hit) => (
                      <div key={hit.id} className="space-y-1.5 px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {hit.chunkType}
                            </Badge>
                            <span className="font-mono font-semibold text-foreground">
                              {hit.repositoryName}/{hit.filePath}:{hit.startLine}-{hit.endLine}
                            </span>
                            {hit.symbolName && (
                              <span className="font-mono text-[11px] text-brand-text">
                                ({hit.symbolName})
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {Math.round(hit.score * 100)}% match
                          </span>
                        </div>
                        {(hit.relatedDocs.length > 0 || hit.relatedTests.length > 0) && (
                          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                            {hit.relatedDocs.length > 0 && (
                              <span>Docs: {hit.relatedDocs.join(", ")}</span>
                            )}
                            {hit.relatedTests.length > 0 && (
                              <span>Tests: {hit.relatedTests.join(", ")}</span>
                            )}
                          </div>
                        )}
                        <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded bg-muted/40 p-2 font-mono text-[11px] text-foreground/90">
                          {hit.content.slice(0, 420)}
                        </pre>
                      </div>
                    ))}
                  </HairlineList>
                )
              )}
            </div>
          )}

          {allPrs.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                All Project Pull Requests
              </h4>
              <HairlineList>
                {allPrs.slice(0, 12).map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <a
                        href={pr.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium hover:underline"
                      >
                        <GitPullRequest className="h-3.5 w-3.5 text-muted-foreground" />#
                        {pr.prNumber} {pr.title}
                      </a>
                      <p className="text-[11px] text-muted-foreground">
                        {pr.repoFullName} · {pr.sourceBranch} → {pr.targetBranch}
                        {typeof pr.changedFilesCount === "number"
                          ? ` · ${pr.changedFilesCount} files`
                          : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {pr.state}
                    </Badge>
                  </div>
                ))}
              </HairlineList>
            </div>
          )}

          {allRuns.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                All Project Actions Runs
              </h4>
              <HairlineList>
                {allRuns.slice(0, 12).map((run) => (
                  <div
                    key={run.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <a
                        href={run.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium hover:underline"
                      >
                        {run.name} {run.runNumber ? `#${run.runNumber}` : ""}
                      </a>
                      <p className="text-[11px] text-muted-foreground">
                        {run.repoFullName} · {run.branch ?? "branch"} ·{" "}
                        {run.conclusion ?? run.status}
                      </p>
                    </div>
                    {canManageIntegrations && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleRerun(run.repoId, run.githubRunId)}
                      >
                        <RotateCcw className="mr-1 h-3 w-3" />
                        Re-run
                      </Button>
                    )}
                  </div>
                ))}
              </HairlineList>
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Azure Board */}
        <TabsContent value="board" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              {project.azureConnection ? (
                <span>
                  Connected to{" "}
                  <strong className="text-foreground">
                    {project.azureConnection.organization}/{project.azureConnection.azureProject}
                  </strong>
                  {project.azureConnection.lastSyncedAt &&
                    ` · synced ${formatRelativeTime(project.azureConnection.lastSyncedAt)}`}
                </span>
              ) : (
                <span>No Azure DevOps board linked to this project yet.</span>
              )}
            </div>
            {canEdit && (
              <div className="flex items-center gap-2">
                {project.azureConnection && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() =>
                        handleConnectAzure(project.azureConnection?.azureProject)
                      }
                    >
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      Sync Board
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => setDeletingAzureOpen(true)}
                    >
                      Unlink
                    </Button>
                  </>
                )}
                <Button size="sm" onClick={() => setAzureConnectOpen(true)}>
                  {project.azureConnection ? "Switch Board" : "Connect Azure Board"}
                </Button>
              </div>
            )}
          </div>

          {!project.azureConnection ? (
            <EmptySection
              icon={Kanban}
              title="No Azure DevOps board connected"
              description="Connect your project's Azure Board to sync work items, user stories, bugs, and tasks directly into this workspace."
              action={
                canEdit ? (
                  <Button size="sm" onClick={() => setAzureConnectOpen(true)}>
                    Connect Azure Board
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-4">
                <div className="relative md:col-span-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={azSearch}
                    onChange={(e) => setAzSearch(e.target.value)}
                    placeholder="Filter by ID, title, or assignee..."
                    className="pl-8"
                  />
                </div>
                <Select value={azTypeFilter} onValueChange={setAzTypeFilter}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Types</SelectItem>
                    {azTypes.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-2">
                  <Select value={azStateFilter} onValueChange={setAzStateFilter}>
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                      <SelectValue placeholder="All States" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All States</SelectItem>
                      {azStates.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAzViewMode((m) => (m === "table" ? "board" : "table"))}
                  >
                    {azViewMode === "table" ? "Board" : "List"}
                  </Button>
                </div>
              </div>

              {azViewMode === "table" ? (
                <div className="overflow-x-auto rounded-lg border border-border bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">ID</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>State</TableHead>
                        <TableHead>Assignee</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredWorkItems.map((wi) => (
                        <TableRow key={wi.id}>
                          <TableCell className="font-mono text-xs">
                            {wi.url ? (
                              <a
                                href={wi.url}
                                target="_blank"
                                rel="noreferrer"
                                className="hover:underline"
                              >
                                AB#{wi.externalId}
                              </a>
                            ) : (
                              `AB#${wi.externalId}`
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-medium">{wi.title}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {wi.workItemType}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[11px]">
                              {wi.state}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {wi.assignedTo ?? "Unassigned"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {boardColumns.map(([state, items]) => (
                    <div
                      key={state}
                      className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{state}</span>
                        <span className="text-muted-foreground">{items.length}</span>
                      </div>
                      <div className="space-y-2">
                        {items.slice(0, 25).map((wi) => (
                          <div
                            key={wi.id}
                            className="space-y-1 rounded-md border border-border bg-card p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="font-mono">AB#{wi.externalId}</span>
                              <span>{wi.workItemType}</span>
                            </div>
                            <p className="font-medium leading-snug">{wi.title}</p>
                            {wi.assignedTo && (
                              <p className="text-[11px] text-muted-foreground">{wi.assignedTo}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* TAB 4: Release Notes */}
        <TabsContent value="releases" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Releases and release notes scoped to {project.name}.
            </p>
            <Button size="sm" variant="outline" asChild>
              <Link href="/releases">Open Release Notes Workspace</Link>
            </Button>
          </div>
          {project.projectReleases.length === 0 ? (
            <EmptySection
              icon={Rocket}
              title="No releases yet"
              description="Generate release notes from a merged PR or configure a GitHub webhook from Release Notes."
              action={
                <Button size="sm" asChild>
                  <Link href="/releases">Go to Release Notes</Link>
                </Button>
              }
            />
          ) : (
            <HairlineList>
              {project.projectReleases.map((rel) => (
                <div
                  key={rel.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      href={`/releases/${rel.id}`}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {rel.name} ({rel.version})
                    </Link>
                    <p className="text-[11px] text-muted-foreground">
                      {rel.environment} · {rel.repository?.fullName ?? "Project"} ·{" "}
                      {rel.sourceBranch ?? "branch"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {rel.status.replace(/_/g, " ")}
                    </Badge>
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/releases/${rel.id}`}>Open</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>

        {/* TAB 5: Delivery Channels */}
        <TabsContent value="channels" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Teams channels &amp; Email groups receiving {project.name} releases and schedules.
            </p>
            {canEdit && (
              <Button size="sm" onClick={() => setChannelOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Channel
              </Button>
            )}
          </div>
          {project.destinations.length === 0 ? (
            <EmptySection
              icon={Bell}
              title="No project channels linked"
              description="Add a Microsoft Teams Workflows webhook or Email group to notify this project's team automatically."
              action={
                canEdit ? (
                  <Button size="sm" onClick={() => setChannelOpen(true)}>
                    Add Channel
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <HairlineList>
              {project.destinations.map((dest) => (
                <div
                  key={dest.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-foreground">{dest.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {dest.channelType === "MICROSOFT_TEAMS"
                        ? dest.teamsWebhookUrl || "Microsoft Teams Webhook"
                        : dest.emailRecipients.join(", ") || "Email recipients"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {dest.channelType}
                    </Badge>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 w-7 p-0 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => handleDeleteChannel(dest.id)}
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
      </Tabs>

      {/* Connect GitHub Repo Dialog */}
      <Dialog open={connectRepoOpen} onOpenChange={setConnectRepoOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Connect GitHub Repository</DialogTitle>
            <DialogDescription>
              Attach a GitHub repository directly to {project.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
              />
              <Button
                disabled={isPending || !repoInput.trim()}
                onClick={() => handleConnectRepo()}
              >
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Connect
              </Button>
            </div>
            {hasGitHubAuth && (
              <div className="space-y-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingAvailable}
                  onClick={handleLoadAvailableRepos}
                >
                  {loadingAvailable && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Browse Accessible Repositories
                </Button>
                {availableRepos.length > 0 && (() => {
                  const connectedSet = new Set(
                    project.repositories.map((pr) => pr.fullName.toLowerCase()),
                  );
                  const unlinked = availableRepos.filter(
                    (r) => !connectedSet.has(r.fullName.toLowerCase()),
                  );
                  if (unlinked.length === 0) {
                    return (
                      <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                        All accessible repositories are already connected to this project.
                      </p>
                    );
                  }
                  return (
                    <div className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
                      {unlinked.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <span className="truncate font-mono">{r.fullName}</span>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleConnectRepo(r.fullName)}
                          >
                            Connect
                          </Button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Connect Azure Board Dialog */}
      <Dialog open={azureConnectOpen} onOpenChange={setAzureConnectOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Connect Azure DevOps Board</DialogTitle>
            <DialogDescription>
              Link an Azure DevOps board strictly under {project.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {azureOAuth?.oauthConfigured && (
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  {azureOAuth.connected
                    ? `Azure OAuth connected (${azureOAuth.azureUsername ?? "Microsoft"})`
                    : "Connect Azure Auth to sign in with Microsoft"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const res = await getAzureOAuthUrlAction(`/projects/${project.id}?tab=board`);
                      if (!res.ok) {
                        setFeedback({ type: "error", message: res.error });
                        return;
                      }
                      window.location.href = res.url;
                    })
                  }
                >
                  {azureOAuth.connected ? "Switch Account" : "Connect Azure Auth"}
                </Button>
              </div>
            )}

            {azureOAuth?.organizations && azureOAuth.organizations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">Discovered orgs:</span>
                {azureOAuth.organizations.map((org) => (
                  <button
                    key={org}
                    type="button"
                    onClick={() => setAzOrg(org)}
                    className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      azOrg === org
                        ? "border-brand/40 bg-brand-subtle text-brand-text"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {org}
                  </button>
                ))}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Organization</Label>
                <Input
                  value={azOrg}
                  onChange={(e) => setAzOrg(e.target.value)}
                  placeholder="MechlinTechno"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  PAT{" "}
                  {azureOAuth?.connected
                    ? "(optional, Azure Auth connected)"
                    : azureDefaults.hasEnvPat
                      ? "(optional)"
                      : ""}
                </Label>
                <Input
                  type="password"
                  value={azPat}
                  onChange={(e) => setAzPat(e.target.value)}
                  placeholder={
                    azureOAuth?.connected
                      ? "Using Azure OAuth"
                      : azureDefaults.hasEnvPat
                        ? "Using env PAT"
                        : "Paste Azure PAT"
                  }
                  autoComplete="new-password"
                />
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={discoveringAz || !azOrg.trim()}
              onClick={handleDiscoverAzure}
            >
              {discoveringAz && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Discover Organization Projects
            </Button>

            {discoveredAz.length > 0 ? (
              <div className="space-y-1.5">
                <Label>Azure Project</Label>
                <Select value={azProjectName} onValueChange={setAzProjectName}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Choose Azure project" />
                  </SelectTrigger>
                  <SelectContent>
                    {discoveredAz.map((p) => (
                      <SelectItem key={p.id} value={p.name}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Azure Project Name</Label>
                <Input
                  value={azProjectName}
                  onChange={(e) => setAzProjectName(e.target.value)}
                  placeholder="Tapsy"
                />
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setAzureConnectOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={isPending || !azOrg.trim() || !azProjectName.trim()}
                onClick={() => handleConnectAzure()}
              >
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Connect &amp; Sync Board
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Project Channel Dialog */}
      <Dialog open={channelOpen} onOpenChange={setChannelOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add Delivery Channel</DialogTitle>
            <DialogDescription>
              Connect a client/team email list or Microsoft Teams channel for {project.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateChannel} className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  type: "EMAIL" as DeliveryChannelType,
                  title: "Client / Team Email",
                  desc: "Send reports & release notes via SMTP email",
                },
                {
                  type: "MICROSOFT_TEAMS" as DeliveryChannelType,
                  title: "Microsoft Teams",
                  desc: "Post Adaptive Cards via Teams Workflows",
                },
              ].map((opt) => {
                const selected = channelType === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => setChannelType(opt.type)}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-border hover:bg-muted/30"
                    }`}
                  >
                    <p className="text-xs font-semibold text-foreground">{opt.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Channel / List Name</Label>
              <Input
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder={
                  channelType === "EMAIL"
                    ? `${project.code} Client Stakeholders`
                    : `${project.code} Releases`
                }
                required
              />
            </div>

            {channelType === "MICROSOFT_TEAMS" ? (
              <div className="space-y-1.5">
                <Label className="text-xs">Teams Workflows Webhook URL</Label>
                <Input
                  value={channelWebhookUrl}
                  onChange={(e) => setChannelWebhookUrl(e.target.value)}
                  placeholder="https://prod-xx.logic.azure.com:443/workflows/..."
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  From Teams channel &rarr; Workflows &rarr; Post to a channel when a webhook request is received.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Recipient Emails (To — comma or newline separated)</Label>
                  <Textarea
                    rows={3}
                    value={channelEmails}
                    onChange={(e) => setChannelEmails(e.target.value)}
                    placeholder="client@acme.com, pm@company.com"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">CC Emails (optional)</Label>
                  <Input
                    value={channelCcEmails}
                    onChange={(e) => setChannelCcEmails(e.target.value)}
                    placeholder="lead@company.com"
                  />
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChannelOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Save Channel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingRepoId)}
        onOpenChange={(open) => {
          if (!open) setDeletingRepoId(null);
        }}
        title="Disconnect Repository?"
        description="Removes synced workflow runs and PRs for this repository from this project."
        confirmLabel="Disconnect"
        onConfirm={handleRemoveRepo}
        isPending={isPending}
      />

      <ConfirmDialog
        open={deletingAzureOpen}
        onOpenChange={setDeletingAzureOpen}
        title="Unlink Azure DevOps Board?"
        description="Removes the Azure DevOps connection and deletes all synced Azure work items for this project."
        confirmLabel="Unlink Board"
        onConfirm={handleDisconnectAzure}
        isPending={isPending}
      />

      {/* Edit Project Dialog (moved inside Project Hub) */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>
              Update project metadata, owner, status, and stack details.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProjectEdit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Code</Label>
                <Input value={projCode} onChange={(e) => setProjCode(e.target.value)} required />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Project Name</Label>
                <Input value={projName} onChange={(e) => setProjName(e.target.value)} required />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={projStatus}
                  onValueChange={(v) => setProjStatus(v as ProjectStatus)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="PLANNING">Planning</SelectItem>
                    <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                    <SelectItem value="ARCHIVED">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Owner</Label>
                <Select value={projOwnerId} onValueChange={setProjOwnerId}>
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tech Stack</Label>
                <Input
                  value={projTechStack}
                  onChange={(e) => setProjTechStack(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Description</Label>
              <Textarea
                rows={4}
                value={projDescription}
                onChange={(e) => setProjDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteProjectOpen}
        onOpenChange={setDeleteProjectOpen}
        title={`Delete ${project.name}?`}
        description="This permanently deletes the project along with its connected GitHub repository links, synced Azure DevOps work items, and project release records."
        confirmLabel="Delete Project"
        onConfirm={handleDeleteProject}
        isPending={isPending}
      />
    </div>
  );
}
