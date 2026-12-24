"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  GitBranch,
  Kanban,
  KeyRound,
  Loader2,
  Plus,
  Rocket,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Textarea } from "@/components/ui/textarea";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  type AccessibleGitHubRepo,
  connectAndSyncAzureDevOpsAction,
  connectAndSyncGitHubRepoAction,
  createProjectAction,
  discoverAzureProjectsAction,
  fetchAvailableGitHubReposAction,
  getAzureOAuthUrlAction,
  getGitHubOAuthUrlAction,
  removeAzureAccountAction,
  removeGitHubAccountAction,
  saveGitHubPatAction,
} from "@/lib/actions/operations";
import { createDestinationAction } from "@/lib/actions/scheduler";
import { formatRelativeTime } from "@/lib/constants";
import type { ProjectStatus } from "@/lib/domain-types";
import type {
  AzureOAuthStatus,
  DiscoveredAzureProject,
  GitHubOAuthStatus,
  ProjectItem,
} from "@/lib/services/operations";
import type { DeliveryChannelType } from "@/lib/services/scheduler";

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  ACTIVE: "Active",
  PLANNING: "Planning",
  MAINTENANCE: "Maintenance",
  ARCHIVED: "Archived",
};

interface ProjectsWorkspaceProps {
  projects: ProjectItem[];
  users: { id: string; name: string }[];
  githubOAuth: GitHubOAuthStatus | null;
  azureOAuth?: AzureOAuthStatus | null;
  azureDefaults: { defaultOrganization: string; hasEnvPat: boolean };
  initialNotice?: string | null;
  initialError?: string | null;
  canEdit: boolean;
}

export function ProjectsWorkspace({
  projects,
  users,
  githubOAuth,
  azureOAuth,
  azureDefaults,
  initialNotice,
  initialError,
  canEdit,
}: ProjectsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [banner, setBanner] = useState<ToastMessage | null>(
    initialError
      ? { type: "error", message: initialError }
      : initialNotice
        ? { type: "success", message: initialNotice }
        : null,
  );

  useEffect(() => {
    if (initialNotice || initialError) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [initialNotice, initialError]);

  // GitHub & Azure Auth modals
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [azureAuthDialogOpen, setAzureAuthDialogOpen] = useState(false);
  const [patInput, setPatInput] = useState("");

  // Step-by-Step Create Project Wizard
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [createdProject, setCreatedProject] = useState<{
    id: string;
    code: string;
    name: string;
  } | null>(null);

  // Step 1: Project details
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("ACTIVE");
  const [techStack, setTechStack] = useState("");
  const [ownerId, setOwnerId] = useState("NONE");

  // Step 2: Connect GitHub repos (0..N)
  const [repoInput, setRepoInput] = useState("");
  const [availableRepos, setAvailableRepos] = useState<AccessibleGitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [queuedRepos, setQueuedRepos] = useState<string[]>([]);
  const [connectedRepos, setConnectedRepos] = useState<
    Array<{ fullName: string; runsCount: number; prsCount: number }>
  >([]);

  // Step 3: Connect Azure DevOps board
  const [azOrg, setAzOrg] = useState(azureDefaults.defaultOrganization);
  const [azPat, setAzPat] = useState("");
  const [discoveredAzProjects, setDiscoveredAzProjects] = useState<DiscoveredAzureProject[]>([]);
  const [selectedAzProject, setSelectedAzProject] = useState("");
  const [discoveringAz, setDiscoveringAz] = useState(false);
  const [connectedAzureSummary, setConnectedAzureSummary] = useState<string | null>(null);

  // Step 4: Connect Delivery Channels
  const [channelType, setChannelType] = useState<DeliveryChannelType>("EMAIL");
  const [channelName, setChannelName] = useState("");
  const [channelWebhookUrl, setChannelWebhookUrl] = useState("");
  const [channelEmails, setChannelEmails] = useState("");
  const [channelCcEmails, setChannelCcEmails] = useState("");
  const [queuedChannels, setQueuedChannels] = useState<
    Array<{
      name: string;
      channelType: DeliveryChannelType;
      teamsWebhookUrl: string | null;
      emailRecipients: string[];
      ccRecipients: string[];
    }>
  >([]);
  const [addedChannels, setAddedChannels] = useState<Array<{ name: string; type: string }>>([]);

  function openCreateWizard() {
    setWizardError(null);
    setCreatedProject(null);
    setWizardStep(1);
    setCode("");
    setName("");
    setDescription("");
    setStatus("ACTIVE");
    setTechStack("");
    setOwnerId("NONE");
    setRepoInput("");
    setQueuedRepos([]);
    setConnectedRepos([]);
    setAzOrg(azureDefaults.defaultOrganization);
    setAzPat("");
    setDiscoveredAzProjects([]);
    setSelectedAzProject("");
    setConnectedAzureSummary(null);
    setChannelName("");
    setChannelWebhookUrl("");
    setChannelEmails("");
    setChannelCcEmails("");
    setQueuedChannels([]);
    setAddedChannels([]);
    setWizardOpen(true);
  }

  function handleCreateAndFinish() {
    if (createdProject) {
      setWizardOpen(false);
      router.push(`/projects/${createdProject.id}`);
      return;
    }

    if (!code.trim() || !name.trim()) {
      setWizardStep(1);
      setWizardError("Enter a Project Code and Project Name first.");
      return;
    }

    setWizardError(null);
    startTransition(async () => {
      const res = await createProjectAction({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || null,
        status,
        techStack: techStack.trim() || null,
        ownerId: ownerId === "NONE" ? null : ownerId,
      });
      if (!res.ok) {
        setWizardStep(1);
        setWizardError(res.error);
        return;
      }

      const proj = res.project;
      setCreatedProject(proj);

      for (const repo of queuedRepos) {
        await connectAndSyncGitHubRepoAction({
          repoInput: repo,
          projectId: proj.id,
          importReadmeToDocs: false,
        });
      }

      if (azOrg.trim() && selectedAzProject.trim()) {
        await connectAndSyncAzureDevOpsAction({
          projectId: proj.id,
          organization: azOrg.trim(),
          azureProject: selectedAzProject.trim(),
          pat: azPat.trim() || null,
        });
      }

      for (const ch of queuedChannels) {
        await createDestinationAction({
          name: ch.name,
          channelType: ch.channelType,
          projectId: proj.id,
          isActive: true,
          teamsWebhookUrl: ch.teamsWebhookUrl,
          emailRecipients: ch.emailRecipients,
          ccRecipients: ch.ccRecipients,
        });
      }

      setWizardOpen(false);
      router.refresh();
      router.push(`/projects/${proj.id}`);
    });
  }

  async function loadMyGitHubRepos() {
    setLoadingRepos(true);
    setWizardError(null);
    const res = await fetchAvailableGitHubReposAction();
    setLoadingRepos(false);
    if (!res.ok) {
      setWizardError(res.error);
      return;
    }
    setAvailableRepos(res.repos);
  }

  function handleAddRepoInWizard(repoValue?: string) {
    const target = (repoValue ?? repoInput).trim();
    if (!target) return;
    setWizardError(null);

    if (!createdProject) {
      setQueuedRepos((prev) => (prev.includes(target) ? prev : [...prev, target]));
      setRepoInput("");
      return;
    }

    startTransition(async () => {
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: target,
        projectId: createdProject.id,
        importReadmeToDocs: false,
      });
      if (!res.ok) {
        setWizardError(res.error);
        return;
      }
      setConnectedRepos((prev) => [
        ...prev.filter((r) => r.fullName !== res.fullName),
        { fullName: res.fullName, runsCount: res.runsCount, prsCount: res.prsCount },
      ]);
      setRepoInput("");
      router.refresh();
    });
  }

  async function handleDiscoverAzProjects() {
    if (!azOrg.trim()) return;
    setDiscoveringAz(true);
    setWizardError(null);
    const res = await discoverAzureProjectsAction({
      organization: azOrg.trim(),
      pat: azPat.trim() || null,
    });
    setDiscoveringAz(false);
    if (!res.ok) {
      setWizardError(res.error);
      return;
    }
    setDiscoveredAzProjects(res.projects);
    if (res.projects.length > 0 && !selectedAzProject) {
      setSelectedAzProject(res.projects[0].name);
    }
  }

  function handleConnectAzureInWizard() {
    if (!createdProject || !azOrg.trim() || !selectedAzProject.trim()) return;
    setWizardError(null);
    startTransition(async () => {
      const res = await connectAndSyncAzureDevOpsAction({
        projectId: createdProject.id,
        organization: azOrg.trim(),
        azureProject: selectedAzProject.trim(),
        pat: azPat.trim() || null,
      });
      if (!res.ok) {
        setWizardError(res.error);
        return;
      }
      setConnectedAzureSummary(
        `${azOrg.trim()}/${selectedAzProject.trim()} · ${res.syncedCount} work item(s) synced`,
      );
      router.refresh();
    });
  }

  function handleAddChannelInWizard() {
    if (!channelName.trim()) return;
    setWizardError(null);
    const emails = channelEmails
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ccEmails = channelCcEmails
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!createdProject) {
      setQueuedChannels((prev) => [
        ...prev,
        {
          name: channelName.trim(),
          channelType,
          teamsWebhookUrl:
            channelType === "MICROSOFT_TEAMS" ? channelWebhookUrl.trim() || null : null,
          emailRecipients: channelType === "EMAIL" ? emails : [],
          ccRecipients: channelType === "EMAIL" ? ccEmails : [],
        },
      ]);
      setChannelName("");
      setChannelWebhookUrl("");
      setChannelEmails("");
      setChannelCcEmails("");
      return;
    }

    startTransition(async () => {
      const res = await createDestinationAction({
        name: channelName.trim(),
        channelType,
        projectId: createdProject.id,
        isActive: true,
        teamsWebhookUrl:
          channelType === "MICROSOFT_TEAMS" ? channelWebhookUrl.trim() || null : null,
        emailRecipients: channelType === "EMAIL" ? emails : [],
        ccRecipients: channelType === "EMAIL" ? ccEmails : [],
      });
      if (!res.success) {
        setWizardError(res.error ?? "Failed to create delivery channel");
        return;
      }
      setAddedChannels((prev) => [
        ...prev,
        {
          name: channelName.trim(),
          type: channelType === "MICROSOFT_TEAMS" ? "Microsoft Teams" : "Email List",
        },
      ]);
      setChannelName("");
      setChannelWebhookUrl("");
      setChannelEmails("");
      setChannelCcEmails("");
      router.refresh();
    });
  }

  function handleGitHubOAuthConnect() {
    startTransition(async () => {
      const res = await getGitHubOAuthUrlAction("/projects");
      if (!res.ok) {
        setBanner({ type: "error", message: res.error });
        return;
      }
      window.location.href = res.url;
    });
  }

  function handleAzureOAuthConnect() {
    startTransition(async () => {
      const res = await getAzureOAuthUrlAction("/projects");
      if (!res.ok) {
        setBanner({ type: "error", message: res.error });
        return;
      }
      window.location.href = res.url;
    });
  }

  function handleSavePat() {
    if (!patInput.trim()) return;
    startTransition(async () => {
      const res = await saveGitHubPatAction(patInput.trim());
      if (!res.ok) {
        setBanner({ type: "error", message: res.error });
        return;
      }
      setPatInput("");
      setAuthDialogOpen(false);
      setBanner({ type: "success", message: `Saved GitHub PAT (@${res.githubUsername}).` });
      router.refresh();
    });
  }

  const totalRepos = projects.reduce((sum, p) => sum + p.repositories.length, 0);
  const totalBoards = projects.filter((p) => Boolean(p.azureConnection)).length;
  const totalWorkItems = projects.reduce((sum, p) => sum + p._count.azureWorkItems, 0);

  return (
    <div className="space-y-6">
      <FloatingToast toast={banner} onDismiss={() => setBanner(null)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {githubOAuth && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
              <GitBranch className="h-3 w-3" />
              GitHub:{" "}
              {githubOAuth.accounts?.length
                ? `${githubOAuth.accounts.length} connected`
                : "Not connected"}
              {githubOAuth.organizations && githubOAuth.organizations.length > 0
                ? ` · ${githubOAuth.organizations.length} org(s)`
                : ""}
            </span>
          )}
          {azureOAuth && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
              <Kanban className="h-3 w-3" />
              Azure:{" "}
              {azureOAuth.accounts?.length
                ? `${azureOAuth.accounts.length} connected`
                : azureDefaults.hasEnvPat
                  ? "PAT ready"
                  : "Not connected"}
            </span>
          )}
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setAuthDialogOpen(true)}>
              <KeyRound className="mr-1.5 h-3.5 w-3.5" />
              GitHub Auth
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAzureAuthDialogOpen(true)}>
              <Kanban className="mr-1.5 h-3.5 w-3.5" />
              Azure Auth
            </Button>
            <Button size="sm" onClick={openCreateWizard}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Project
            </Button>
          </div>
        )}
      </div>

      <MetricStrip
        items={[
          { label: "Projects", value: projects.length },
          { label: "GitHub Repos", value: totalRepos },
          { label: "Azure Boards", value: totalBoards },
          { label: "Synced Work Items", value: totalWorkItems },
        ]}
      />

      {projects.length === 0 ? (
        <EmptySection
          icon={FolderKanban}
          title="No projects registered yet"
          description="Create your first software project and connect its GitHub repositories, Azure DevOps board, and notification channels step by step."
          action={
            canEdit ? (
              <Button size="sm" onClick={openCreateWizard}>
                <Plus className="mr-1.5 h-4 w-4" />
                Create First Project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="divide-y divide-border/70 border-y border-border/70">
          {projects.map((proj) => (
            <div
              key={proj.id}
              onClick={() => router.push(`/projects/${proj.id}`)}
              className="group flex cursor-pointer flex-col justify-between gap-4 px-2 py-4 transition-colors hover:bg-card/80 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="truncate text-[15px] font-semibold text-foreground transition-colors group-hover:text-brand-text">
                    {proj.name}
                  </h3>
                  <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground">
                    {proj.code}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        proj.status === "ACTIVE"
                          ? "bg-status-success"
                          : proj.status === "MAINTENANCE"
                            ? "bg-status-warning"
                            : proj.status === "ARCHIVED"
                              ? "bg-muted-foreground/50"
                              : "bg-status-info"
                      }`}
                    />
                    {PROJECT_STATUS_LABELS[proj.status]}
                  </span>
                  {proj.techStack && (
                    <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline-block">
                      · {proj.techStack}
                    </span>
                  )}
                </div>

                {proj.description ? (
                  <p className="line-clamp-1 text-xs leading-relaxed text-muted-foreground">
                    {proj.description}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground/75">
                    Connect repositories, Azure Boards, and delivery channels inside this project.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-5 text-xs text-muted-foreground lg:shrink-0">
                <div className="flex flex-wrap items-center gap-5">
                  <span className="inline-flex items-center gap-1.5" title="GitHub Repositories">
                    <GitBranch className="h-3.5 w-3.5 text-muted-foreground/80" />
                    <span className="font-mono font-medium text-foreground tabular-nums">
                      {proj.repositories.length}
                    </span>
                    <span>{proj.repositories.length === 1 ? "repo" : "repos"}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5" title="Azure DevOps Board">
                    <Kanban className="h-3.5 w-3.5 text-muted-foreground/80" />
                    {proj.azureConnection ? (
                      <span>
                        <span className="font-medium text-foreground">
                          {proj.azureConnection.azureProject}
                        </span>{" "}
                        <span className="font-mono tabular-nums">
                          · {proj._count.azureWorkItems}
                        </span>
                        {proj.azureConnection.lastSyncedAt && (
                          <span className="hidden text-[11px] text-muted-foreground xl:inline">
                            {" "}
                            · {formatRelativeTime(proj.azureConnection.lastSyncedAt)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>No board</span>
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1.5" title="Delivery Channels">
                    <Bell className="h-3.5 w-3.5 text-muted-foreground/80" />
                    <span className="font-mono font-medium text-foreground tabular-nums">
                      {proj._count.destinations ?? proj.destinations?.length ?? 0}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5" title="Releases">
                    <Rocket className="h-3.5 w-3.5 text-muted-foreground/80" />
                    <span className="font-mono font-medium text-foreground tabular-nums">
                      {proj._count.projectReleases ?? 0}
                    </span>
                  </span>
                </div>

                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors group-hover:border-brand/40 group-hover:text-brand-text">
                  Open
                  <ArrowRight className="h-3 w-3" />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full-Height Freely Navigable Create Project Wizard */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="w-[95vw] overflow-hidden p-0 sm:h-[600px] sm:max-w-5xl">
          <div className="flex h-full flex-col sm:flex-row">
            {/* Left Step Rail — freely navigable in any order */}
            <aside className="flex shrink-0 flex-col justify-between border-b border-border bg-muted/25 p-5 sm:w-64 sm:border-b-0 sm:border-r sm:p-6">
              <div className="space-y-6">
                <DialogHeader className="space-y-1 text-left">
                  <DialogTitle className="text-base font-semibold">New Project</DialogTitle>
                  <DialogDescription className="text-xs">
                    Configure any section in any order, then create your project.
                  </DialogDescription>
                </DialogHeader>

                <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-1">
                  {[
                    {
                      step: 1 as const,
                      label: "Project Details",
                      icon: FolderKanban,
                      ready: Boolean(code.trim() && name.trim()),
                    },
                    {
                      step: 2 as const,
                      label: "GitHub Repos",
                      icon: GitBranch,
                      ready: queuedRepos.length > 0 || connectedRepos.length > 0,
                    },
                    {
                      step: 3 as const,
                      label: "Azure Board",
                      icon: Kanban,
                      ready: Boolean(selectedAzProject.trim() || connectedAzureSummary),
                    },
                    {
                      step: 4 as const,
                      label: "Emails & Teams",
                      icon: Bell,
                      ready: queuedChannels.length > 0 || addedChannels.length > 0,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = wizardStep === item.step;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        onClick={() => {
                          setWizardError(null);
                          setWizardStep(item.step);
                        }}
                        className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-all ${
                          active
                            ? "bg-background text-foreground shadow-2xs ring-1 ring-border"
                            : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.ready && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Live Setup Summary */}
              <div className="hidden space-y-1.5 rounded-lg border border-border/70 bg-background/80 p-3 text-[11px] text-muted-foreground sm:block">
                <p className="font-semibold text-foreground">
                  {code.trim() ? code.trim().toUpperCase() : "Project Summary"}
                </p>
                <p className="truncate">{name.trim() || "Untitled project"}</p>
                <p>
                  {queuedRepos.length + connectedRepos.length} repo(s) ·{" "}
                  {selectedAzProject.trim() ? selectedAzProject.trim() : "No Azure board"} ·{" "}
                  {queuedChannels.length + addedChannels.length} channel(s)
                </p>
              </div>
            </aside>

            {/* Right Full-Height Content Area */}
            <div
              key={wizardStep}
              className="flex flex-1 flex-col justify-between overflow-y-auto p-6 sm:p-8 animate-in fade-in duration-200"
            >
              <div className="flex flex-1 flex-col space-y-5">
                {wizardError && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                    {wizardError}
                  </p>
                )}

                {wizardStep === 1 && (
                  <div className="flex flex-1 flex-col space-y-5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Project Details</h3>
                      <p className="text-xs text-muted-foreground">
                        Core metadata, ownership, and technology stack for your software project.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label>Project Code *</Label>
                        <Input
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          placeholder="TAPSY"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label>Project Name *</Label>
                        <Input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Tapsy Platform"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label>Status</Label>
                        <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
                          <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(PROJECT_STATUS_LABELS).map(([k, label]) => (
                              <SelectItem key={k} value={k}>
                                {label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Owner</Label>
                        <Select value={ownerId} onValueChange={setOwnerId}>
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
                        <Label>Tech Stack</Label>
                        <Input
                          value={techStack}
                          onChange={(e) => setTechStack(e.target.value)}
                          placeholder="Next.js, NestJS, Prisma"
                        />
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col space-y-1.5">
                      <Label>Description &amp; Scope</Label>
                      <Textarea
                        className="flex-1 min-h-[140px] resize-none"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe what this project does, its services, and key architecture notes..."
                      />
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="flex flex-1 flex-col space-y-5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">GitHub Repositories</h3>
                      <p className="text-xs text-muted-foreground">
                        Add one or more GitHub repositories (e.g. backend and frontend) to connect on creation.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={repoInput}
                        onChange={(e) => setRepoInput(e.target.value)}
                        placeholder="owner/repo or https://github.com/owner/repo"
                      />
                      <Button
                        type="button"
                        disabled={isPending || !repoInput.trim()}
                        onClick={() => handleAddRepoInWizard()}
                      >
                        {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Add Repo
                      </Button>
                    </div>

                    {(githubOAuth?.connected || githubOAuth?.patConfigured) && (
                      <div className="flex flex-1 flex-col space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-muted-foreground">
                            Browse Accessible GitHub Repositories
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={loadingRepos}
                            onClick={loadMyGitHubRepos}
                          >
                            {loadingRepos && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            Load Repositories
                          </Button>
                        </div>
                        {availableRepos.length > 0 && (() => {
                          const existingSet = new Set([
                            ...projects.flatMap((p) =>
                              p.repositories.map((pr) => pr.fullName.toLowerCase()),
                            ),
                            ...queuedRepos.map((q) => q.toLowerCase()),
                            ...connectedRepos.map((c) => c.fullName.toLowerCase()),
                          ]);
                          const unlinked = availableRepos.filter(
                            (r) => !existingSet.has(r.fullName.toLowerCase()),
                          );
                          if (unlinked.length === 0) {
                            return (
                              <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                                All accessible repositories are already connected or staged.
                              </p>
                            );
                          }
                          return (
                            <div className="max-h-48 flex-1 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
                              {unlinked.slice(0, 30).map((r) => (
                                <div
                                  key={r.id}
                                  className="flex items-center justify-between px-3 py-2 text-xs"
                                >
                                  <span className="truncate font-mono">{r.fullName}</span>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isPending}
                                    onClick={() => handleAddRepoInWizard(r.fullName)}
                                  >
                                    Add
                                  </Button>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {(queuedRepos.length > 0 || connectedRepos.length > 0) && (
                      <div className="space-y-2 rounded-md border border-border p-3">
                        <p className="text-xs font-medium">Selected Repositories</p>
                        <div className="space-y-1.5">
                          {queuedRepos.map((fullName) => (
                            <div
                              key={fullName}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="inline-flex items-center gap-1.5 font-mono">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                {fullName}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setQueuedRepos((prev) => prev.filter((r) => r !== fullName))
                                }
                                className="cursor-pointer text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                          {connectedRepos.map((r) => (
                            <div
                              key={r.fullName}
                              className="flex items-center justify-between text-xs text-muted-foreground"
                            >
                              <span className="inline-flex items-center gap-1.5 font-mono text-foreground">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                {r.fullName}
                              </span>
                              <span>
                                {r.runsCount} runs · {r.prsCount} PRs
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="flex flex-1 flex-col space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">Azure DevOps Board</h3>
                        <p className="text-xs text-muted-foreground">
                          Discover your organization&apos;s Azure projects and link one to sync work items.
                        </p>
                      </div>
                      {azureOAuth?.oauthConfigured && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={handleAzureOAuthConnect}
                        >
                          {azureOAuth.connected ? "Add Azure Account" : "Connect Azure Auth"}
                        </Button>
                      )}
                    </div>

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

                    <div className="grid gap-4 sm:grid-cols-2">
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
                          Personal Access Token{" "}
                          {azureOAuth?.connected
                            ? "(optional, Azure Auth connected)"
                            : azureDefaults.hasEnvPat
                              ? "(optional, env PAT set)"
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
                                ? "Using configured PAT"
                                : "Paste Azure PAT"
                          }
                          autoComplete="new-password"
                        />
                      </div>
                    </div>

                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={discoveringAz || !azOrg.trim()}
                        onClick={handleDiscoverAzProjects}
                      >
                        {discoveringAz && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Discover Organization Boards
                      </Button>
                    </div>

                    {discoveredAzProjects.length > 0 ? (
                      <div className="space-y-1.5">
                        <Label>Select Azure Project</Label>
                        <Select value={selectedAzProject} onValueChange={setSelectedAzProject}>
                          <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                            <SelectValue placeholder="Choose Azure DevOps project" />
                          </SelectTrigger>
                          <SelectContent>
                            {discoveredAzProjects.map((p) => (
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
                          value={selectedAzProject}
                          onChange={(e) => setSelectedAzProject(e.target.value)}
                          placeholder="Or type exact Azure Project name (e.g. Tapsy)"
                        />
                      </div>
                    )}

                    {createdProject && selectedAzProject.trim() && (
                      <div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending || !azOrg.trim() || !selectedAzProject.trim()}
                          onClick={handleConnectAzureInWizard}
                        >
                          {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                          Sync Selected Board Now
                        </Button>
                      </div>
                    )}

                    {(connectedAzureSummary || (!createdProject && selectedAzProject.trim())) && (
                      <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        {connectedAzureSummary ||
                          `Staged ${azOrg.trim()}/${selectedAzProject.trim()}. Will sync when project is created.`}
                      </div>
                    )}
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="flex flex-1 flex-col space-y-5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        Client Emails &amp; Teams Channels
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Link client email lists or Microsoft Teams webhooks for release notes, MOMs, and scheduled reports.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Channel Type</Label>
                        <Select
                          value={channelType}
                          onValueChange={(v) => setChannelType(v as DeliveryChannelType)}
                        >
                          <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EMAIL">Client / Team Email List</SelectItem>
                            <SelectItem value="MICROSOFT_TEAMS">Microsoft Teams (Workflows)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Channel / List Name</Label>
                        <Input
                          value={channelName}
                          onChange={(e) => setChannelName(e.target.value)}
                          placeholder={
                            channelType === "EMAIL"
                              ? "Client Stakeholders"
                              : "Engineering Releases"
                          }
                        />
                      </div>
                    </div>

                    {channelType === "MICROSOFT_TEAMS" ? (
                      <div className="space-y-1.5">
                        <Label>Teams Workflows Webhook URL</Label>
                        <Input
                          value={channelWebhookUrl}
                          onChange={(e) => setChannelWebhookUrl(e.target.value)}
                          placeholder="https://prod-xx.logic.azure.com:443/workflows/..."
                        />
                      </div>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label>Recipient Emails (To, comma separated)</Label>
                          <Input
                            value={channelEmails}
                            onChange={(e) => setChannelEmails(e.target.value)}
                            placeholder="client@acme.com, pm@company.com"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>CC Emails (optional)</Label>
                          <Input
                            value={channelCcEmails}
                            onChange={(e) => setChannelCcEmails(e.target.value)}
                            placeholder="lead@company.com"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending || !channelName.trim()}
                        onClick={handleAddChannelInWizard}
                      >
                        {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Add Channel
                      </Button>
                    </div>

                    {(queuedChannels.length > 0 || addedChannels.length > 0) && (
                      <div className="space-y-1.5 rounded-md border border-border p-3 text-xs">
                        {queuedChannels.map((c, idx) => (
                          <div key={`${c.name}-${idx}`} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              <span className="font-medium">{c.name}</span>
                              <span className="text-muted-foreground">({c.channelType})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedChannels((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        {addedChannels.map((c, idx) => (
                          <div key={`added-${c.name}-${idx}`} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            <span className="font-medium">{c.name}</span>
                            <span className="text-muted-foreground">({c.type})</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Bottom Footer across all steps */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <div>
                  {wizardStep === 1 ? (
                    <Button type="button" variant="outline" onClick={() => setWizardOpen(false)}>
                      Cancel
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
                    >
                      Previous
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {wizardStep < 4 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setWizardStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))}
                    >
                      Next
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button type="button" disabled={isPending} onClick={handleCreateAndFinish}>
                    {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    {createdProject ? "Open Project" : "Create Project"}
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* GitHub Auth / Multi-Account & Org PAT Dialog */}
      <Dialog open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>GitHub Accounts &amp; Organizations</DialogTitle>
            <DialogDescription>
              Connect multiple GitHub OAuth accounts or save Personal Access Tokens for different organizations.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-border p-3 text-xs">
              <div>
                <p className="font-medium">GitHub OAuth</p>
                <p className="text-muted-foreground">
                  {githubOAuth?.accounts?.length
                    ? `${githubOAuth.accounts.length} account(s) connected`
                    : "Not connected"}
                </p>
              </div>
              <Button
                size="sm"
                disabled={!githubOAuth?.oauthConfigured || isPending}
                onClick={handleGitHubOAuthConnect}
              >
                Add OAuth Account
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </div>

            {githubOAuth?.accounts && githubOAuth.accounts.length > 0 && (
              <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                {githubOAuth.accounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold">@{acc.username}</span>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {acc.kind}
                        </Badge>
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {acc.organizations.length > 0
                          ? `Orgs: ${acc.organizations.join(", ")}`
                          : "Personal repos"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await removeGitHubAccountAction(acc.id);
                          router.refresh();
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 rounded-md border border-border p-3">
              <Label className="text-xs">Add Org / Account PAT</Label>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="ghp_... (repo + workflow + read:org)"
                  autoComplete="new-password"
                />
                <Button size="sm" disabled={!patInput.trim() || isPending} onClick={handleSavePat}>
                  Save
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Azure OAuth Dialog */}
      <Dialog open={azureAuthDialogOpen} onOpenChange={setAzureAuthDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Azure DevOps Authentication</DialogTitle>
            <DialogDescription>
              Connect Microsoft Entra ID OAuth accounts to discover Azure DevOps organizations and sync boards securely.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-border p-3 text-xs">
              <div>
                <p className="font-medium">Azure OAuth (Microsoft Entra ID)</p>
                <p className="text-muted-foreground">
                  {azureOAuth?.accounts?.length
                    ? `${azureOAuth.accounts.length} account(s) connected`
                    : azureOAuth?.oauthConfigured
                      ? "Not connected"
                      : "Set AZURE_CLIENT_ID & AZURE_CLIENT_SECRET on backend"}
                </p>
              </div>
              <Button
                size="sm"
                disabled={!azureOAuth?.oauthConfigured || isPending}
                onClick={handleAzureOAuthConnect}
              >
                Add Azure Account
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </div>

            {azureOAuth?.accounts && azureOAuth.accounts.length > 0 && (
              <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                {azureOAuth.accounts.map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold">{acc.username}</span>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {acc.organizations.length > 0
                          ? `Orgs: ${acc.organizations.join(", ")}`
                          : "Connected"}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await removeAzureAccountAction(acc.id);
                          router.refresh();
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {azureOAuth?.callbackUrl && (
              <div className="rounded-md border border-border/70 bg-muted/25 p-3 text-[11px] text-muted-foreground">
                <p className="font-medium text-foreground">Azure App Registration Redirect URI</p>
                <p className="mt-0.5 break-all font-mono">{azureOAuth.callbackUrl}</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
