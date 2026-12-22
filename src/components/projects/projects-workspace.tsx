"use client";

import { useState, useTransition } from "react";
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
  Pencil,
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
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { MetricStrip } from "@/components/shared/metric-strip";
import {
  type AccessibleGitHubRepo,
  clearGitHubPatAction,
  connectAndSyncAzureDevOpsAction,
  connectAndSyncGitHubRepoAction,
  createProjectAction,
  deleteProjectAction,
  disconnectGitHubOAuthAction,
  discoverAzureProjectsAction,
  fetchAvailableGitHubReposAction,
  getGitHubOAuthUrlAction,
  saveGitHubPatAction,
  updateProjectAction,
} from "@/lib/actions/operations";
import { createDestinationAction } from "@/lib/actions/scheduler";
import { formatRelativeTime } from "@/lib/constants";
import type { ProjectStatus } from "@/lib/domain-types";
import type {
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
  azureDefaults: { defaultOrganization: string; hasEnvPat: boolean };
  initialNotice?: string | null;
  initialError?: string | null;
  canEdit: boolean;
}

export function ProjectsWorkspace({
  projects,
  users,
  githubOAuth,
  azureDefaults,
  initialNotice,
  initialError,
  canEdit,
}: ProjectsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [banner, setBanner] = useState<{ type: "success" | "error"; message: string } | null>(
    initialError
      ? { type: "error", message: initialError }
      : initialNotice
        ? { type: "success", message: initialNotice }
        : null,
  );

  // Edit / Delete existing project
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<ProjectItem | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // GitHub Auth modal
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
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
  const [channelType, setChannelType] = useState<DeliveryChannelType>("MICROSOFT_TEAMS");
  const [channelName, setChannelName] = useState("");
  const [channelWebhookUrl, setChannelWebhookUrl] = useState("");
  const [channelEmails, setChannelEmails] = useState("");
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
    setConnectedRepos([]);
    setAzOrg(azureDefaults.defaultOrganization);
    setAzPat("");
    setDiscoveredAzProjects([]);
    setSelectedAzProject("");
    setConnectedAzureSummary(null);
    setChannelName("");
    setChannelWebhookUrl("");
    setChannelEmails("");
    setAddedChannels([]);
    setWizardOpen(true);
  }

  function openEdit(proj: ProjectItem) {
    setEditError(null);
    setEditing(proj);
    setCode(proj.code);
    setName(proj.name);
    setDescription(proj.description ?? "");
    setStatus(proj.status);
    setTechStack(proj.techStack ?? "");
    setOwnerId(proj.ownerId ?? "NONE");
    setEditOpen(true);
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditError(null);
    startTransition(async () => {
      const res = await updateProjectAction(editing.id, {
        code,
        name,
        description: description || null,
        status,
        techStack: techStack || null,
        ownerId: ownerId === "NONE" ? null : ownerId,
      });
      if (!res.ok) {
        setEditError(res.error);
        return;
      }
      setEditOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      const res = await deleteProjectAction(deleting.id);
      if (!res.ok) {
        setBanner({ type: "error", message: res.error });
      } else {
        setBanner({ type: "success", message: `Deleted ${deleting.name}.` });
      }
      setDeleting(null);
      router.refresh();
    });
  }

  function handleWizardStep1(e: React.FormEvent) {
    e.preventDefault();
    setWizardError(null);
    startTransition(async () => {
      const res = await createProjectAction({
        code,
        name,
        description: description || null,
        status,
        techStack: techStack || null,
        ownerId: ownerId === "NONE" ? null : ownerId,
      });
      if (!res.ok) {
        setWizardError(res.error);
        return;
      }
      setCreatedProject(res.project);
      setWizardStep(2);
      router.refresh();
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
    if (!createdProject || !target) return;
    setWizardError(null);
    startTransition(async () => {
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: target,
        projectId: createdProject.id,
        importReadmeToDocs: true,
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
    if (!createdProject || !channelName.trim()) return;
    setWizardError(null);
    const emails = channelEmails
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await createDestinationAction({
        name: channelName.trim(),
        channelType,
        projectId: createdProject.id,
        isActive: true,
        teamsWebhookUrl:
          channelType === "MICROSOFT_TEAMS" ? channelWebhookUrl.trim() || null : null,
        emailRecipients: channelType === "EMAIL" ? emails : [],
      });
      if (!res.success) {
        setWizardError(res.error ?? "Failed to create delivery channel");
        return;
      }
      setAddedChannels((prev) => [
        ...prev,
        {
          name: channelName.trim(),
          type: channelType === "MICROSOFT_TEAMS" ? "Microsoft Teams" : "Email Group",
        },
      ]);
      setChannelName("");
      setChannelWebhookUrl("");
      setChannelEmails("");
      router.refresh();
    });
  }

  function handleGitHubOAuthConnect() {
    startTransition(async () => {
      const res = await getGitHubOAuthUrlAction();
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
    <div className="space-y-8">
      <MetricStrip
        items={[
          { label: "Projects", value: projects.length },
          { label: "GitHub Repos", value: totalRepos },
          { label: "Azure Boards", value: totalBoards },
          { label: "Synced Work Items", value: totalWorkItems },
        ]}
      />

      {banner && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs ${
            banner.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            className="ml-4 text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {githubOAuth && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1">
              <GitBranch className="h-3 w-3" />
              GitHub:{" "}
              {githubOAuth.connected
                ? `@${githubOAuth.githubUsername}`
                : githubOAuth.patConfigured
                  ? `PAT (@${githubOAuth.patUsername})`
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
            <Button size="sm" onClick={openCreateWizard}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Project
            </Button>
          </div>
        )}
      </div>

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
        <HairlineList>
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/projects/${proj.id}`}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {proj.code}
                  </Link>
                  <Link
                    href={`/projects/${proj.id}`}
                    className="text-sm font-semibold text-foreground hover:underline"
                  >
                    {proj.name}
                  </Link>
                  <Badge variant="outline" className="text-[11px] font-normal">
                    {PROJECT_STATUS_LABELS[proj.status]}
                  </Badge>
                  {proj.techStack && (
                    <span className="truncate text-xs text-muted-foreground">
                      · {proj.techStack}
                    </span>
                  )}
                </div>

                {proj.description && (
                  <p className="line-clamp-1 text-xs text-muted-foreground">{proj.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <GitBranch className="h-3.5 w-3.5" />
                    {proj.repositories.length}{" "}
                    {proj.repositories.length === 1 ? "repo" : "repos"}
                    {proj.repositories.length > 0 &&
                      ` (${proj.repositories.map((r) => r.fullName.split("/")[1] || r.fullName).join(", ")})`}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Kanban className="h-3.5 w-3.5" />
                    {proj.azureConnection
                      ? `${proj.azureConnection.azureProject} (${proj._count.azureWorkItems} items)`
                      : "No Azure Board"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Bell className="h-3.5 w-3.5" />
                    {proj._count.destinations ?? proj.destinations?.length ?? 0} channels
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Rocket className="h-3.5 w-3.5" />
                    {proj._count.projectReleases ?? 0} releases
                  </span>
                  {proj.azureConnection?.lastSyncedAt && (
                    <span>Synced {formatRelativeTime(proj.azureConnection.lastSyncedAt)}</span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/projects/${proj.id}`}>
                    Open Hub
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
                {canEdit && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0"
                      onClick={() => openEdit(proj)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleting(proj)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </HairlineList>
      )}

      {/* 4-Step Create Project Onboarding Wizard */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Project Workspace</DialogTitle>
            <DialogDescription>
              Step {wizardStep} of 4 —{" "}
              {wizardStep === 1
                ? "Define project identity"
                : wizardStep === 2
                  ? "Connect GitHub repositories"
                  : wizardStep === 3
                    ? "Connect Azure DevOps board"
                    : "Connect notification channels"}
            </DialogDescription>
          </DialogHeader>

          {/* Clean Step Progress Bar */}
          <div className="grid grid-cols-4 gap-2 text-[11px]">
            {[
              { step: 1, label: "1. Project" },
              { step: 2, label: "2. GitHub Repos" },
              { step: 3, label: "3. Azure Board" },
              { step: 4, label: "4. Channels" },
            ].map((item) => (
              <div
                key={item.step}
                className={`border-b-2 pb-1.5 font-medium ${
                  wizardStep === item.step
                    ? "border-primary text-foreground"
                    : wizardStep > item.step
                      ? "border-emerald-500 text-emerald-600 dark:text-emerald-400"
                      : "border-border text-muted-foreground"
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>

          {wizardError && (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {wizardError}
            </p>
          )}

          {wizardStep === 1 && (
            <form onSubmit={handleWizardStep1} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Project Code</Label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="TAPSY"
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Project Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tapsy Platform"
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short architectural summary of this product..."
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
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
              </div>
              <div className="space-y-1.5">
                <Label>Tech Stack</Label>
                <Input
                  value={techStack}
                  onChange={(e) => setTechStack(e.target.value)}
                  placeholder="Next.js, NestJS, PostgreSQL, Prisma"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setWizardOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create & Connect GitHub
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </DialogFooter>
            </form>
          )}

          {wizardStep === 2 && createdProject && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Project <strong>{createdProject.name}</strong> created. Connect one or more GitHub
                repositories (e.g., backend + frontend) below, or skip for now.
              </p>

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
                  Connect Repo
                </Button>
              </div>

              {(githubOAuth?.connected || githubOAuth?.patConfigured) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Or browse your accessible repositories
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loadingRepos}
                      onClick={loadMyGitHubRepos}
                    >
                      {loadingRepos && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                      Load GitHub Repos
                    </Button>
                  </div>
                  {availableRepos.length > 0 && (
                    <div className="max-h-36 overflow-y-auto rounded-md border border-border divide-y divide-border/60">
                      {availableRepos.slice(0, 20).map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between px-3 py-1.5 text-xs"
                        >
                          <span className="font-mono truncate">{r.fullName}</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => handleAddRepoInWizard(r.fullName)}
                          >
                            Connect
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {connectedRepos.length > 0 && (
                <div className="space-y-1.5 rounded-md border border-border p-3">
                  <p className="text-xs font-medium">Connected to {createdProject.code}</p>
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
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setWizardStep(3)}>
                  {connectedRepos.length > 0 ? "Next: Azure Board" : "Skip for now"}
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </DialogFooter>
            </div>
          )}

          {wizardStep === 3 && createdProject && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Link an Azure DevOps board to <strong>{createdProject.name}</strong> and sync its
                work items.
              </p>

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
                    Personal Access Token{" "}
                    {azureDefaults.hasEnvPat ? "(optional — env PAT set)" : ""}
                  </Label>
                  <Input
                    type="password"
                    value={azPat}
                    onChange={(e) => setAzPat(e.target.value)}
                    placeholder={azureDefaults.hasEnvPat ? "Using configured PAT" : "Paste Azure PAT"}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={discoveringAz || !azOrg.trim()}
                  onClick={handleDiscoverAzProjects}
                >
                  {discoveringAz && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Discover Boards
                </Button>
              </div>

              {discoveredAzProjects.length > 0 ? (
                <div className="flex flex-col gap-2 sm:flex-row">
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
                  <Button
                    type="button"
                    disabled={isPending || !selectedAzProject}
                    onClick={handleConnectAzureInWizard}
                  >
                    {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Connect & Sync
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={selectedAzProject}
                    onChange={(e) => setSelectedAzProject(e.target.value)}
                    placeholder="Or type exact Azure Project name (e.g. Tapsy)"
                  />
                  <Button
                    type="button"
                    disabled={isPending || !azOrg.trim() || !selectedAzProject.trim()}
                    onClick={handleConnectAzureInWizard}
                  >
                    {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Connect & Sync
                  </Button>
                </div>
              )}

              {connectedAzureSummary && (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {connectedAzureSummary}
                </div>
              )}

              <DialogFooter className="justify-between sm:justify-between">
                <Button type="button" variant="ghost" onClick={() => setWizardStep(2)}>
                  Back
                </Button>
                <Button type="button" variant="outline" onClick={() => setWizardStep(4)}>
                  {connectedAzureSummary ? "Next: Delivery Channels" : "Skip for now"}
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </DialogFooter>
            </div>
          )}

          {wizardStep === 4 && createdProject && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Attach Microsoft Teams workflow webhooks or Email groups to{" "}
                <strong>{createdProject.name}</strong> for release notes & MOM delivery.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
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
                      <SelectItem value="MICROSOFT_TEAMS">Microsoft Teams (Workflows)</SelectItem>
                      <SelectItem value="EMAIL">Email Group</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Channel Name</Label>
                  <Input
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder={
                      channelType === "MICROSOFT_TEAMS"
                        ? `${createdProject.code} Releases`
                        : `${createdProject.code} Stakeholders`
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
                <div className="space-y-1.5">
                  <Label>Recipient Emails (comma separated)</Label>
                  <Input
                    value={channelEmails}
                    onChange={(e) => setChannelEmails(e.target.value)}
                    placeholder="lead@company.com, qa@company.com"
                  />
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

              {addedChannels.length > 0 && (
                <div className="space-y-1 rounded-md border border-border p-3 text-xs">
                  {addedChannels.map((c, idx) => (
                    <div key={`${c.name}-${idx}`} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="font-medium">{c.name}</span>
                      <span className="text-muted-foreground">({c.type})</span>
                    </div>
                  ))}
                </div>
              )}

              <DialogFooter className="justify-between sm:justify-between">
                <Button type="button" variant="ghost" onClick={() => setWizardStep(3)}>
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setWizardOpen(false);
                    router.push(`/projects/${createdProject.id}`);
                  }}
                >
                  Open Project Hub
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Existing Project */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            {editError && <p className="text-xs text-destructive">{editError}</p>}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} required />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Project Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
            <div className="space-y-1.5">
              <Label>Tech Stack</Label>
              <Input value={techStack} onChange={(e) => setTechStack(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* GitHub Auth / Org PAT Dialog */}
      <Dialog open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>GitHub Authentication</DialogTitle>
            <DialogDescription>
              Connect GitHub via OAuth or save a Personal Access Token for restricted organizations.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-md border border-border p-3 text-xs">
              <div>
                <p className="font-medium">GitHub OAuth</p>
                <p className="text-muted-foreground">
                  {githubOAuth?.connected
                    ? `Connected as @${githubOAuth.githubUsername}`
                    : "Not connected"}
                </p>
              </div>
              {githubOAuth?.connected ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    startTransition(async () => {
                      await disconnectGitHubOAuthAction();
                      router.refresh();
                    })
                  }
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={!githubOAuth?.oauthConfigured || isPending}
                  onClick={handleGitHubOAuthConnect}
                >
                  Connect OAuth
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <div className="space-y-2 rounded-md border border-border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Org PAT Fallback</Label>
                {githubOAuth?.patConfigured && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-[11px] text-destructive"
                    onClick={() =>
                      startTransition(async () => {
                        await clearGitHubPatAction();
                        router.refresh();
                      })
                    }
                  >
                    Clear PAT
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="ghp_... (repo + workflow scope)"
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

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? ""}?`}
        description="This permanently deletes the project along with its connected GitHub repository links and synced Azure DevOps work items."
        confirmLabel="Delete Project"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
