"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Kanban,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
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
import { TechStackBadges, TechStackInput } from "@/components/shared/tech-stack-input";
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  AzureBoardPicker,
  type AzureBoardAuthSource,
} from "@/components/projects/azure-board-picker";
import { GitHubRepoBrowser } from "@/components/projects/github-repo-browser";
import { DocumentationWorkspace } from "@/components/documentation/documentation-workspace";
import {
  type AccessibleGitHubRepo,
  type AzureWorkItemDetail,
  connectAndSyncAzureDevOpsAction,
  connectAndSyncGitHubRepoAction,
  deleteAzureConnectionAction,
  deleteGitHubRepoAction,
  deleteProjectAction,
  discoverAzureProjectsAction,
  fetchAvailableGitHubReposAction,
  fetchAzureSyncStatusAction,
  fetchAzureWorkItemDetailAction,
  fetchRepoPullRequestsAction,
  getAzureOAuthUrlAction,
  rerunGitHubWorkflowRunAction,
  searchProjectRepoContextAction,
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
  GitHubConnectedAccount,
  ProjectDetailResponse,
  RepoSemanticSearchHit,
} from "@/lib/services/operations";
import type { DeliveryChannelType } from "@/lib/services/scheduler";

interface ProjectDetailWorkspaceProps {
  project: ProjectDetailResponse["project"];
  users: { id: string; name: string }[];
  hasGitHubAuth: boolean;
  githubAccounts?: GitHubConnectedAccount[];
  azureOAuth?: AzureOAuthStatus | null;
  azureDefaults: { defaultOrganization: string; hasEnvPat: boolean };
  initialNotice?: string | null;
  initialError?: string | null;
  canEdit: boolean;
  canManageIntegrations?: boolean;
  canManageRestricted?: boolean;
  initialTab?: string;
}

const VALID_TABS = new Set(["overview", "repositories", "board", "releases", "channels", "documentation"]);

function azureHtmlToText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function ProjectDetailWorkspace({
  project,
  users,
  hasGitHubAuth,
  githubAccounts = [],
  azureOAuth,
  azureDefaults,
  initialNotice,
  initialError,
  canEdit,
  canManageIntegrations: canManageIntegrationsProp,
  initialTab,
}: ProjectDetailWorkspaceProps) {
  const canManageIntegrations = canManageIntegrationsProp ?? canEdit;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState(
    initialTab && VALID_TABS.has(initialTab) ? initialTab : "overview",
  );
  const [feedback, setFeedback] = useState<ToastMessage | null>(
    initialError
      ? { type: "error", message: initialError }
      : initialNotice
        ? { type: "success", message: initialNotice }
        : null,
  );

  useEffect(() => {
    if (initialNotice || initialError) {
      const url = new URL(window.location.href);
      url.searchParams.delete("azure");
      url.searchParams.delete("azure_error");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, [initialNotice, initialError]);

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
  const [selectedGhAccountId, setSelectedGhAccountId] = useState("ALL");
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [deletingRepoId, setDeletingRepoId] = useState<string | null>(null);
  const [visiblePrCount, setVisiblePrCount] = useState(10);
  const [extraPrPage, setExtraPrPage] = useState(1);
  const [loadingMorePrs, setLoadingMorePrs] = useState(false);
  const [hasMoreRemotePrs, setHasMoreRemotePrs] = useState(project.repositories.length > 0);
  const [extraPrs, setExtraPrs] = useState<
    Array<{
      id: string;
      prNumber: number;
      title: string;
      state: string;
      author: string | null;
      sourceBranch: string | null;
      targetBranch: string | null;
      htmlUrl: string;
      changedFilesCount?: number | null;
      updatedAt: string | Date;
      repoFullName: string;
    }>
  >([]);

  // Repository Semantic Search state
  const [repoSearchQuery, setRepoSearchQuery] = useState("");
  const [repoSearchHits, setRepoSearchHits] = useState<RepoSemanticSearchHit[] | null>(null);
  const [searchingRepoContext, setSearchingRepoContext] = useState(false);

  // Azure Board connect / filter state
  const [azAuthSource, setAzAuthSource] = useState<AzureBoardAuthSource>(
    azureOAuth?.connected ? "oauth" : "env-pat",
  );
  const availableAzOrgs = useMemo(() => {
    const ordered =
      azAuthSource === "env-pat"
        ? [
            azureDefaults.defaultOrganization,
            ...(azureOAuth?.organizations ?? []),
            project.azureConnection?.organization ?? "",
          ]
        : [
            ...(azureOAuth?.organizations ?? []),
            azureDefaults.defaultOrganization,
            project.azureConnection?.organization ?? "",
          ];
    return Array.from(new Set(ordered.map((o) => o.trim()).filter(Boolean)));
  }, [
    azAuthSource,
    azureOAuth?.organizations,
    azureDefaults.defaultOrganization,
    project.azureConnection?.organization,
  ]);
  const [azureConnectOpen, setAzureConnectOpen] = useState(false);
  const [azOrg, setAzOrg] = useState(
    project.azureConnection?.organization ||
      (azureOAuth?.connected
        ? azureOAuth.organizations?.[0]
        : azureDefaults.defaultOrganization) ||
      azureDefaults.defaultOrganization ||
      azureOAuth?.organizations?.[0] ||
      "",
  );
  const [discoveredAz, setDiscoveredAz] = useState<DiscoveredAzureProject[]>([]);
  const [azProjectName, setAzProjectName] = useState(
    project.azureConnection?.azureProject ?? "",
  );
  const [discoveringAz, setDiscoveringAz] = useState(false);
  const [connectingAzOAuth, setConnectingAzOAuth] = useState(false);
  const [azDiscoverError, setAzDiscoverError] = useState<string | null>(null);
  const [deletingAzureOpen, setDeletingAzureOpen] = useState(false);
  const [azSyncStatus, setAzSyncStatus] = useState<{
    status: "idle" | "syncing" | "completed" | "failed";
    syncedCount: number;
    totalCount: number;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!project.azureConnection) return;
    let active = true;
    void fetchAzureSyncStatusAction(project.id).then((res) => {
      if (active && res.ok && res.status === "syncing") {
        setAzSyncStatus({
          status: "syncing",
          syncedCount: res.syncedCount,
          totalCount: res.totalCount,
          error: null,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [project.id, project.azureConnection]);

  useEffect(() => {
    if (azSyncStatus?.status !== "syncing") return;
    const timer = setInterval(() => {
      void fetchAzureSyncStatusAction(project.id).then((res) => {
        if (!res.ok) return;
        if (res.status === "syncing") {
          setAzSyncStatus({
            status: "syncing",
            syncedCount: res.syncedCount,
            totalCount: res.totalCount,
            error: null,
          });
          return;
        }
        if (res.status === "completed") {
          setAzSyncStatus(null);
          setFeedback({
            type: "success",
            message: `Synced ${res.syncedCount.toLocaleString()} work item(s) from Azure Boards.`,
          });
          router.refresh();
        } else if (res.status === "failed") {
          setAzSyncStatus(null);
          setFeedback({
            type: "error",
            message: res.error || "Azure Boards background sync failed.",
          });
        } else {
          setAzSyncStatus(null);
        }
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [azSyncStatus?.status, project.id, router]);

  const [azViewMode, setAzViewMode] = useState<"table" | "board">("table");
  const [azSearch, setAzSearch] = useState("");
  const [azTypeFilter, setAzTypeFilter] = useState("ALL");
  const [azStateFilter, setAzStateFilter] = useState("ALL");
  const [selectedWorkItem, setSelectedWorkItem] = useState<
    ProjectDetailResponse["project"]["azureWorkItems"][number] | null
  >(null);
  const [workItemDetail, setWorkItemDetail] = useState<AzureWorkItemDetail | null>(null);
  const [loadingWorkItem, setLoadingWorkItem] = useState(false);

  // Delivery Channel modal
  const [channelOpen, setChannelOpen] = useState(false);
  const [channelType, setChannelType] = useState<DeliveryChannelType>("EMAIL");
  const [channelName, setChannelName] = useState("");
  const [channelWebhookUrl, setChannelWebhookUrl] = useState("");
  const [channelEmails, setChannelEmails] = useState("");
  const [channelCcEmails, setChannelCcEmails] = useState("");

  const allRuns = useMemo(
    () =>
      project.repositories
        .flatMap((repo) =>
          repo.workflowRuns.map((run) => ({
            ...run,
            repoFullName: repo.fullName,
            repoId: repo.id,
          })),
        )
        .sort(
          (a, b) =>
            new Date(b.startedAt ?? 0).getTime() - new Date(a.startedAt ?? 0).getTime() ||
            (b.runNumber ?? 0) - (a.runNumber ?? 0),
        ),
    [project.repositories],
  );

  const allPrs = useMemo(() => {
    const merged = new Map<
      string,
      {
        id: string;
        prNumber: number;
        title: string;
        state: string;
        author: string | null;
        sourceBranch: string | null;
        targetBranch: string | null;
        htmlUrl: string;
        changedFilesCount?: number | null;
        updatedAt: string | Date;
        repoFullName: string;
      }
    >();
    for (const repo of project.repositories) {
      for (const pr of repo.pullRequests) {
        merged.set(`${repo.fullName}#${pr.prNumber}`, {
          ...pr,
          repoFullName: repo.fullName,
        });
      }
    }
    for (const pr of extraPrs) {
      const key = `${pr.repoFullName}#${pr.prNumber}`;
      if (!merged.has(key)) {
        merged.set(key, pr);
      }
    }
    return Array.from(merged.values()).sort(
      (a, b) =>
        b.prNumber - a.prNumber ||
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }, [project.repositories, extraPrs]);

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

  async function handleLoadAvailableRepos(accountIdOverride?: string) {
    setLoadingAvailable(true);
    const targetAccount =
      accountIdOverride ?? (selectedGhAccountId === "ALL" ? undefined : selectedGhAccountId);
    const res = await fetchAvailableGitHubReposAction(targetAccount);
    setLoadingAvailable(false);
    if (!res.ok) {
      setFeedback({ type: "error", message: res.error });
      return;
    }
    setAvailableRepos(res.repos);
  }

  async function handleOpenWorkItem(
    wi: ProjectDetailResponse["project"]["azureWorkItems"][number],
  ) {
    setSelectedWorkItem(wi);
    setWorkItemDetail(null);
    setLoadingWorkItem(true);
    try {
      const res = await fetchAzureWorkItemDetailAction(wi.id);
      if (res.ok) {
        setWorkItemDetail(res.detail);
      }
    } finally {
      setLoadingWorkItem(false);
    }
  }

  async function handleLoadMorePrs() {
    if (allPrs.length > visiblePrCount) {
      setVisiblePrCount((prev) => prev + 15);
      return;
    }
    if (project.repositories.length === 0) return;
    const nextPage = extraPrPage + 1;
    setLoadingMorePrs(true);
    try {
      const results = await Promise.all(
        project.repositories.map((r) => fetchRepoPullRequestsAction(r.id, nextPage, "all")),
      );
      const nextItems: typeof extraPrs = [];
      let anyMore = false;
      for (const r of results) {
        if (r.ok) {
          if (r.hasMore) anyMore = true;
          for (const pr of r.pullRequests) {
            nextItems.push({ ...pr, repoFullName: r.fullName });
          }
        }
      }
      if (nextItems.length > 0) {
        setExtraPrs((prev) => [...prev, ...nextItems]);
        setVisiblePrCount((prev) => prev + nextItems.length);
      }
      setExtraPrPage(nextPage);
      setHasMoreRemotePrs(anyMore);
    } finally {
      setLoadingMorePrs(false);
    }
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

  function handleConnectRepo(targetRepo?: string, accountId?: string | null) {
    const value = (targetRepo ?? repoInput).trim();
    if (!value) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: value,
        projectId: project.id,
        accountId: accountId ?? null,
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
    });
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

  function handleRerun(repoId: string, githubRunId: string) {
    startTransition(async () => {
      const res = await rerunGitHubWorkflowRunAction(repoId, githubRunId, false);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Re-run requested for #${githubRunId}.` });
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
    });
  }

  async function handleDiscoverAzure(
    orgOverride?: string,
    authSourceOverride?: AzureBoardAuthSource,
  ) {
    const targetOrg = (orgOverride ?? azOrg).trim();
    const targetAuth = authSourceOverride ?? azAuthSource;
    if (!targetOrg) return;
    setDiscoveringAz(true);
    setAzDiscoverError(null);
    const res = await discoverAzureProjectsAction({
      organization: targetOrg,
      authSource: targetAuth,
    });
    setDiscoveringAz(false);
    if (!res.ok) {
      setDiscoveredAz([]);
      setAzDiscoverError(res.error);
      return;
    }
    setDiscoveredAz(res.projects);
    setAzProjectName((prev) => {
      if (prev && res.projects.some((p) => p.name === prev)) return prev;
      return res.projects[0]?.name ?? "";
    });
  }

  function handleAuthSourceChange(nextSource: AzureBoardAuthSource) {
    setAzAuthSource(nextSource);
    setAzProjectName("");
    const nextOrg =
      nextSource === "env-pat"
        ? azureDefaults.defaultOrganization || azOrg
        : azureOAuth?.organizations?.[0] || azureDefaults.defaultOrganization || azOrg;
    if (nextOrg && nextOrg !== azOrg) {
      setAzOrg(nextOrg);
    }
    if (nextOrg.trim()) {
      void handleDiscoverAzure(nextOrg, nextSource);
    }
  }

  function openAzureConnectDialog() {
    setAzureConnectOpen(true);
    if (azOrg.trim()) {
      void handleDiscoverAzure(azOrg, azAuthSource);
    }
  }

  async function handleConnectAzureOAuth() {
    setConnectingAzOAuth(true);
    setAzDiscoverError(null);
    try {
      const res = await getAzureOAuthUrlAction(`/projects/${project.id}?tab=board`);
      if (!res.ok) {
        setAzDiscoverError(res.error);
        setFeedback({ type: "error", message: res.error });
        return;
      }
      window.location.assign(res.url);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to start Azure OAuth";
      setAzDiscoverError(message);
      setFeedback({ type: "error", message });
    } finally {
      setConnectingAzOAuth(false);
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
        authSource: azAuthSource,
        background: true,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAzureConnectOpen(false);
      if (res.queued) {
        setAzSyncStatus({
          status: "syncing",
          syncedCount: res.syncedCount ?? 0,
          totalCount: res.totalCount ?? 0,
          error: null,
        });
        setFeedback({
          type: "success",
          message: `Syncing ${azOrg.trim()}/${targetProject} in the background. You can keep working while tickets load.`,
        });
      } else {
        setFeedback({
          type: "success",
          message:
            res.message ||
            `Synced ${res.syncedCount} work item(s) from ${azOrg.trim()}/${targetProject}.`,
        });
      }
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
    });
  }

  function handleDeleteChannel(destId: string) {
    startTransition(async () => {
      const res = await deleteDestinationAction(destId, project.id);
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to remove channel." });
      } else {
        setFeedback({ type: "success", message: "Channel removed." });
      }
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
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="shrink-0 text-muted-foreground">Tech Stack</span>
                  {project.techStack ? (
                    <TechStackBadges value={project.techStack} />
                  ) : (
                    <span className="font-medium">Not specified</span>
                  )}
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
            repositories={project.repositories.map((r) => ({
              id: r.id,
              fullName: r.fullName,
              defaultBranch: r.defaultBranch,
            }))}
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
              <HairlineList>
                {project.repositories.map((repo) => {
                  const isRepoIndexing = repo.indexingStatus === "INDEXING";
                  const repoHref = `/projects/${project.id}/repos/${repo.id}`;
                  return (
                    <div
                      key={repo.id}
                      className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <Link
                        href={repoHref}
                        className="min-w-0 flex-1 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground hover:underline">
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
                      </Link>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={repoHref}>Open Workspace</Link>
                        </Button>
                        {canManageIntegrations && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 border-destructive/30 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => setDeletingRepoId(repo.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </HairlineList>
          )}

          {project.repositories.length > 0 && (
            <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-brand-text" />
                  <h4 className="text-xs font-semibold text-foreground">
                    Smart Code &amp; Docs Search
                  </h4>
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
                    No indexed matches found yet. Open a repository above and click <strong>Deep Index for AI Search</strong> first.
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
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Latest Project Pull Requests
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Showing {Math.min(visiblePrCount, allPrs.length)} of {allPrs.length} (newest first)
                </span>
              </div>
              <HairlineList>
                {allPrs.slice(0, visiblePrCount).map((pr) => (
                  <div
                    key={`${pr.repoFullName}-${pr.prNumber}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <a
                        href={pr.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 font-medium hover:underline"
                      >
                        <GitPullRequest className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">
                          #{pr.prNumber} {pr.title}
                        </span>
                      </a>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {pr.repoFullName} · {pr.sourceBranch} → {pr.targetBranch}
                        {typeof pr.changedFilesCount === "number" && pr.changedFilesCount > 0
                          ? ` · ${pr.changedFilesCount} files`
                          : ""}
                        {` · ${formatRelativeTime(pr.updatedAt)}`}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[10px] uppercase">
                      {pr.state}
                    </Badge>
                  </div>
                ))}
              </HairlineList>
              {(allPrs.length > visiblePrCount || hasMoreRemotePrs) && (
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

          {allRuns.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Latest Project Actions Runs
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Top {Math.min(5, allRuns.length)} most recent
                </span>
              </div>
              <HairlineList>
                {allRuns.slice(0, 5).map((run) => (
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
                        {run.startedAt ? ` · ${formatRelativeTime(run.startedAt)}` : ""}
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
                      disabled={isPending || azSyncStatus?.status === "syncing"}
                      onClick={() =>
                        handleConnectAzure(project.azureConnection?.azureProject)
                      }
                    >
                      <RefreshCw
                        className={`mr-1.5 h-3.5 w-3.5 ${
                          azSyncStatus?.status === "syncing" ? "animate-spin" : ""
                        }`}
                      />
                      {azSyncStatus?.status === "syncing"
                        ? azSyncStatus.totalCount > 0
                          ? `Syncing (${azSyncStatus.syncedCount.toLocaleString()} / ${azSyncStatus.totalCount.toLocaleString()})`
                          : "Syncing Board..."
                        : "Sync Board"}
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
                <Button size="sm" onClick={openAzureConnectDialog}>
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
                  <Button size="sm" onClick={openAzureConnectDialog}>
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

              {azSyncStatus?.status === "syncing" && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand-muted/30 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-text" />
                    <span className="font-medium text-foreground">
                      Syncing work items in background…
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {azSyncStatus.totalCount > 0
                      ? `${azSyncStatus.syncedCount.toLocaleString()} / ${azSyncStatus.totalCount.toLocaleString()}`
                      : "Fetching IDs"}
                  </span>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                Showing {filteredWorkItems.length} of {project.azureWorkItems.length} synced work item(s). Click any item to inspect full details.
              </p>

              {azViewMode === "table" ? (
                <div className="rounded-lg border border-border bg-card">
                  <Table className="w-full table-fixed">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">ID</TableHead>
                        <TableHead className="w-auto">Title</TableHead>
                        <TableHead className="w-28">Type</TableHead>
                        <TableHead className="w-32">State</TableHead>
                        <TableHead className="w-36">Assignee</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredWorkItems.map((wi) => (
                        <TableRow
                          key={wi.id}
                          onClick={() => void handleOpenWorkItem(wi)}
                          className="cursor-pointer transition-colors hover:bg-muted/40"
                        >
                          <TableCell className="truncate font-mono text-xs text-brand-text">
                            AB#{wi.externalId}
                          </TableCell>
                          <TableCell className="max-w-0 text-xs font-medium">
                            <p className="truncate" title={wi.title}>
                              {wi.title}
                            </p>
                          </TableCell>
                          <TableCell className="truncate text-xs text-muted-foreground">
                            {wi.workItemType}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="max-w-full truncate text-[11px]">
                              {wi.state}
                            </Badge>
                          </TableCell>
                          <TableCell className="truncate text-xs text-muted-foreground">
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
                      <div className="max-h-[460px] space-y-2 overflow-y-auto pr-0.5">
                        {items.map((wi) => (
                          <button
                            key={wi.id}
                            type="button"
                            onClick={() => void handleOpenWorkItem(wi)}
                            className="w-full cursor-pointer space-y-1 rounded-md border border-border bg-card p-2.5 text-left text-xs transition-colors hover:border-brand/40 hover:bg-muted/30"
                          >
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="font-mono text-brand-text">AB#{wi.externalId}</span>
                              <span>{wi.workItemType}</span>
                            </div>
                            <p className="line-clamp-2 break-words font-medium leading-snug text-foreground">
                              {wi.title}
                            </p>
                            {wi.assignedTo && (
                              <p className="text-[11px] text-muted-foreground">{wi.assignedTo}</p>
                            )}
                          </button>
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
                  className="flex min-w-0 items-start justify-between gap-3 px-4 py-3 text-xs sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate font-medium text-foreground">{dest.name}</p>
                    <p className="break-all text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
                      {dest.channelType === "MICROSOFT_TEAMS"
                        ? dest.teamsWebhookUrl || "Microsoft Teams Webhook"
                        : dest.emailRecipients.join(", ") || "Email recipients"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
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
        <DialogContent className="max-h-[90vh] overflow-y-auto overflow-x-hidden sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Connect GitHub Repository</DialogTitle>
            <DialogDescription>
              Attach a GitHub repository directly to {project.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-4">
            <div className="flex min-w-0 gap-2">
              <Input
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/owner/repo"
                className="min-w-0 flex-1"
              />
              <Button
                className="shrink-0"
                disabled={isPending || !repoInput.trim()}
                onClick={() => handleConnectRepo()}
              >
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Connect
              </Button>
            </div>
            {hasGitHubAuth && (
              <GitHubRepoBrowser
                accounts={githubAccounts}
                selectedAccountId={selectedGhAccountId}
                onAccountChange={setSelectedGhAccountId}
                repos={availableRepos}
                existingRepoNames={
                  new Set(project.repositories.map((pr) => pr.fullName.toLowerCase()))
                }
                loading={loadingAvailable}
                onLoad={handleLoadAvailableRepos}
                onPick={(r) => handleConnectRepo(r.fullName, r.accountId)}
                actionLabel="Connect"
                disabled={isPending}
                emptyExistingMessage="All accessible repositories are already connected to this project."
              />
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
            <AzureBoardPicker
              azureOAuth={azureOAuth}
              hasEnvPat={azureDefaults.hasEnvPat}
              authSource={azAuthSource}
              onAuthSourceChange={handleAuthSourceChange}
              onConnectOAuth={() => void handleConnectAzureOAuth()}
              isOAuthPending={connectingAzOAuth}
              availableOrgs={availableAzOrgs}
              organization={azOrg}
              onOrganizationChange={(val) => {
                setAzOrg(val);
                setAzProjectName("");
                void handleDiscoverAzure(val, azAuthSource);
              }}
              projects={discoveredAz}
              selectedProject={azProjectName}
              onSelectedProjectChange={setAzProjectName}
              discovering={discoveringAz}
              discoverError={azDiscoverError}
              onRefreshProjects={() => void handleDiscoverAzure(azOrg, azAuthSource)}
            />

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

      {/* In-App Azure Board Work Item Detail Dialog */}
      <Dialog
        open={Boolean(selectedWorkItem)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedWorkItem(null);
            setWorkItemDetail(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto overflow-x-hidden sm:max-w-2xl">
          {selectedWorkItem && (() => {
            const wi = workItemDetail;
            const descText = azureHtmlToText(wi?.descriptionHtml);
            const acText = azureHtmlToText(wi?.acceptanceCriteriaHtml);
            const reproText = azureHtmlToText(wi?.reproStepsHtml);
            const itemUrl = wi?.url ?? selectedWorkItem.url;
            return (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2 pr-6">
                    <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                      AB#{selectedWorkItem.externalId}
                    </span>
                    <Badge variant="outline" className="text-[11px]">
                      {wi?.workItemType ?? selectedWorkItem.workItemType}
                    </Badge>
                    <Badge variant="secondary" className="text-[11px]">
                      {wi?.state ?? selectedWorkItem.state}
                    </Badge>
                    {wi?.parentExternalId && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Parent AB#{wi.parentExternalId}
                      </span>
                    )}
                  </div>
                  <DialogTitle className="text-base leading-snug">
                    {wi?.title ?? selectedWorkItem.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {project.name}
                    {wi?.areaPath ? ` · ${wi.areaPath}` : ""}
                    {wi?.iterationPath ? ` · ${wi.iterationPath}` : ""}
                  </DialogDescription>
                </DialogHeader>

                <div className="min-w-0 space-y-4 text-xs">
                  <div className="grid gap-2.5 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-2">
                    <div>
                      <span className="text-[11px] text-muted-foreground">Assignee</span>
                      <p className="font-medium text-foreground">
                        {(wi?.assignedTo ?? selectedWorkItem.assignedTo) || "Unassigned"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground">Priority</span>
                      <p className="font-medium text-foreground">
                        {(wi?.priority ?? selectedWorkItem.priority) != null
                          ? `P${wi?.priority ?? selectedWorkItem.priority}`
                          : "—"}
                      </p>
                    </div>
                    {wi?.createdBy && (
                      <div>
                        <span className="text-[11px] text-muted-foreground">Created by</span>
                        <p className="font-medium text-foreground">{wi.createdBy}</p>
                      </div>
                    )}
                    {wi?.changedDate && (
                      <div>
                        <span className="text-[11px] text-muted-foreground">Last updated</span>
                        <p className="font-medium text-foreground">
                          {formatRelativeTime(wi.changedDate)}
                        </p>
                      </div>
                    )}
                    {wi?.reason && (
                      <div>
                        <span className="text-[11px] text-muted-foreground">Reason</span>
                        <p className="font-medium text-foreground">{wi.reason}</p>
                      </div>
                    )}
                    {wi?.commentCount != null && (
                      <div>
                        <span className="text-[11px] text-muted-foreground">Comments</span>
                        <p className="font-medium text-foreground">{wi.commentCount}</p>
                      </div>
                    )}
                  </div>

                  {wi?.tags && wi.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {wi.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10.5px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {loadingWorkItem ? (
                    <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-4 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading full description and fields from Azure DevOps...
                    </div>
                  ) : (
                    <>
                      {wi?.liveError && !descText && !acText && !reproText && (
                        <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
                          {wi.liveError}
                        </p>
                      )}
                      {descText && (
                        <div className="space-y-1.5">
                          <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                            Description
                          </Label>
                          <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/70 bg-card p-3 leading-relaxed text-foreground">
                            {descText}
                          </div>
                        </div>
                      )}
                      {acText && (
                        <div className="space-y-1.5">
                          <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                            Acceptance Criteria
                          </Label>
                          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/70 bg-card p-3 leading-relaxed text-foreground">
                            {acText}
                          </div>
                        </div>
                      )}
                      {reproText && (
                        <div className="space-y-1.5">
                          <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">
                            Repro Steps
                          </Label>
                          <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border/70 bg-card p-3 leading-relaxed text-foreground">
                            {reproText}
                          </div>
                        </div>
                      )}
                      {wi?.liveSynced && !descText && !acText && !reproText && (
                        <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                          No description or acceptance criteria written on this Azure Boards item yet.
                        </p>
                      )}
                    </>
                  )}
                </div>

                <DialogFooter className="flex flex-wrap justify-between gap-2 sm:justify-between">
                  <div>
                    {itemUrl && (
                      <Button variant="outline" size="sm" asChild>
                        <a href={itemUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                          Open in Azure DevOps
                        </a>
                      </Button>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setSelectedWorkItem(null);
                      setWorkItemDetail(null);
                    }}
                  >
                    Close
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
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
              <div className="min-w-0 space-y-4">
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs">Recipient Emails (To — comma or newline separated)</Label>
                  <Textarea
                    rows={3}
                    value={channelEmails}
                    onChange={(e) => setChannelEmails(e.target.value)}
                    placeholder="client@acme.com, pm@company.com"
                    className="min-w-0 break-all text-xs"
                    required
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs">CC Emails (optional)</Label>
                  <Input
                    value={channelCcEmails}
                    onChange={(e) => setChannelCcEmails(e.target.value)}
                    placeholder="lead@company.com"
                    className="min-w-0"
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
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
              <div className="min-w-0 space-y-1.5">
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
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs">Tech Stack</Label>
              <TechStackInput value={projTechStack} onChange={setProjTechStack} />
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
