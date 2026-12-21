"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  KeyRound,
  Loader2,
  Lock,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Unlink,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  type AccessibleGitHubRepo,
  clearGitHubPatAction,
  connectAndSyncGitHubRepoAction,
  deleteGitHubRepoAction,
  disconnectGitHubOAuthAction,
  dispatchGitHubWorkflowAction,
  fetchAvailableGitHubReposAction,
  fetchGitHubRepoDetailsAction,
  fetchGitHubRepoFileAction,
  getGitHubOAuthUrlAction,
  importGitHubRepoDocsAction,
  rerunGitHubWorkflowRunAction,
  saveGitHubPatAction,
  syncGitHubRepoAction,
} from "@/lib/actions/operations";
import type {
  GitHubOAuthStatus,
  GitHubRepoDetails,
  GitHubWorkflowDef,
} from "@/lib/services/operations";
import { formatRelativeTime } from "@/lib/constants";

export interface GitHubRepoItem {
  id: string;
  fullName: string;
  defaultBranch: string;
  url: string;
  description: string | null;
  isPrivate: boolean;
  starsCount: number;
  openPrCount: number;
  readmeContent: string | null;
  readmeSyncedAt: Date | string | null;
  lastSyncedAt: Date | string | null;
  project: { id: string; code: string; name: string } | null;
  _count: { workflowRuns: number; pullRequests: number };
}

export interface GitHubRunItem {
  id: string;
  githubRunId: string;
  name: string;
  branch: string | null;
  commitSha: string | null;
  event: string | null;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  runNumber: number | null;
  startedAt: Date | string | null;
  createdAt: Date | string;
  repository: { id: string; fullName: string };
}

export interface GitHubPrItem {
  id: string;
  prNumber: number;
  title: string;
  author: string | null;
  state: string;
  sourceBranch: string | null;
  targetBranch: string | null;
  htmlUrl: string;
  repository: { id: string; fullName: string };
}

interface GitHubWorkspaceProps {
  repositories: GitHubRepoItem[];
  workflowRuns: GitHubRunItem[];
  pullRequests: GitHubPrItem[];
  projects: { id: string; code: string; name: string }[];
  oauthStatus: GitHubOAuthStatus;
  initialNotice?: string | null;
  initialError?: string | null;
  canEdit: boolean;
}

function RunBadge({ status, conclusion }: { status: string; conclusion: string | null }) {
  if (status !== "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700">
        <Clock className="h-3 w-3" />
        {status}
      </span>
    );
  }
  if (conclusion === "success") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        success
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-700">
      <XCircle className="h-3 w-3" />
      {conclusion ?? "failed"}
    </span>
  );
}

export function GitHubWorkspace({
  repositories,
  workflowRuns,
  pullRequests,
  projects,
  oauthStatus,
  initialNotice,
  initialError,
  canEdit,
}: GitHubWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [repoInput, setRepoInput] = useState("");
  const [projectId, setProjectId] = useState("AUTO");
  const [showCustomToken, setShowCustomToken] = useState(false);
  const [customToken, setCustomToken] = useState("");
  const [showPatManager, setShowPatManager] = useState(false);
  const [patInput, setPatInput] = useState("");
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(
    initialError
      ? { type: "error", text: initialError }
      : initialNotice
      ? { type: "success", text: initialNotice }
      : null
  );

  const [availableRepos, setAvailableRepos] = useState<AccessibleGitHubRepo[] | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [viewingReadme, setViewingReadme] = useState<GitHubRepoItem | null>(null);
  const [deletingRepo, setDeletingRepo] = useState<GitHubRepoItem | null>(null);

  // Repository Explorer state (docs/ + Actions dispatch + tech signals)
  const [exploringRepo, setExploringRepo] = useState<GitHubRepoItem | null>(null);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [repoDetails, setRepoDetails] = useState<GitHubRepoDetails | null>(null);
  const [explorerError, setExplorerError] = useState<string | null>(null);
  const [explorerNotice, setExplorerNotice] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<{ path: string; content: string } | null>(null);
  const [selectedWorkflow, setSelectedWorkflow] = useState<GitHubWorkflowDef | null>(null);
  const [dispatchRef, setDispatchRef] = useState("main");
  const [dispatchInputs, setDispatchInputs] = useState<Record<string, string>>({});

  const filteredAvailable = useMemo(() => {
    if (!availableRepos) return [];
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return availableRepos;
    return availableRepos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q)
    );
  }, [availableRepos, pickerSearch]);

  function handleConnectOAuth() {
    setMessage(null);
    startTransition(async () => {
      const res = await getGitHubOAuthUrlAction();
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      window.location.href = res.url;
    });
  }

  function handleDisconnectOAuth() {
    setMessage(null);
    startTransition(async () => {
      const res = await disconnectGitHubOAuthAction();
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setAvailableRepos(null);
      setMessage({ type: "success", text: "GitHub OAuth disconnected." });
      router.refresh();
    });
  }

  function handleSavePat(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await saveGitHubPatAction(patInput);
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setPatInput("");
      setShowPatManager(false);
      setMessage({
        type: "success",
        text: `Saved fallback PAT (@${res.githubUsername}) for restricted organizations.`,
      });
      router.refresh();
    });
  }

  function handleClearPat() {
    setMessage(null);
    startTransition(async () => {
      const res = await clearGitHubPatAction();
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({ type: "success", text: "Cleared saved PAT fallback." });
      router.refresh();
    });
  }

  function handleBrowseRepos() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetchAvailableGitHubReposAction();
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setAvailableRepos(res.repos);
    });
  }

  function handleImportRepo(targetRepoInput: string, explicitToken?: string | null) {
    setMessage(null);
    startTransition(async () => {
      const isAuto = projectId === "AUTO";
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: targetRepoInput,
        projectId: isAuto || projectId === "NONE" ? null : projectId,
        autoCreateProject: isAuto,
        token: explicitToken?.trim() || null,
        importReadmeToDocs: true,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setRepoInput("");
      setCustomToken("");
      setShowCustomToken(false);
      const docsLabel =
        res.docsImportedCount && res.docsImportedCount > 0
          ? `, ${res.docsImportedCount} docs imported`
          : ", README synced";
      const projectLabel = res.projectCode ? ` · Hub Project ${res.projectCode}` : "";
      setMessage({
        type: "success",
        text: `Synced ${res.fullName} (${res.runsCount} workflow runs, ${res.prsCount} PRs${docsLabel}${projectLabel}).`,
      });
      router.refresh();
    });
  }

  function handleConnectForm(e: React.FormEvent) {
    e.preventDefault();
    handleImportRepo(repoInput, showCustomToken ? customToken : null);
  }

  function handleResync(repoId: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await syncGitHubRepoAction(repoId);
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text: `Re-synced ${res.fullName} (${res.runsCount} runs, ${res.prsCount} PRs, ${res.docsImportedCount ?? 0} docs).`,
      });
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deletingRepo) return;
    startTransition(async () => {
      await deleteGitHubRepoAction(deletingRepo.id);
      setDeletingRepo(null);
      router.refresh();
    });
  }

  function openExplorer(repo: GitHubRepoItem) {
    setExploringRepo(repo);
    setRepoDetails(null);
    setPreviewFile(null);
    setSelectedWorkflow(null);
    setExplorerError(null);
    setExplorerNotice(null);
    setDispatchRef(repo.defaultBranch || "main");
    setDispatchInputs({});
    setExplorerLoading(true);

    startTransition(async () => {
      const res = await fetchGitHubRepoDetailsAction(repo.id);
      setExplorerLoading(false);
      if (!res.ok) {
        setExplorerError(res.error);
        return;
      }
      setRepoDetails(res.details);
      setDispatchRef(res.details.repository.defaultBranch || res.details.branches[0] || "main");
      const firstDispatchable = res.details.workflows.find((w) => w.supportsDispatch);
      if (firstDispatchable) {
        selectWorkflowForDispatch(firstDispatchable);
      }
    });
  }

  function selectWorkflowForDispatch(wf: GitHubWorkflowDef) {
    setSelectedWorkflow(wf);
    const defaults: Record<string, string> = {};
    for (const input of wf.inputs) {
      defaults[input.name] = input.default ?? input.options?.[0] ?? "";
    }
    setDispatchInputs(defaults);
  }

  function handlePreviewRepoFile(path: string) {
    if (!exploringRepo) return;
    setExplorerError(null);
    startTransition(async () => {
      const res = await fetchGitHubRepoFileAction(exploringRepo.id, path);
      if (!res.ok) {
        setExplorerError(res.error);
        return;
      }
      setPreviewFile(res.file);
    });
  }

  function handleImportDocs(paths?: string[]) {
    if (!exploringRepo) return;
    setExplorerError(null);
    setExplorerNotice(null);
    startTransition(async () => {
      const res = await importGitHubRepoDocsAction(exploringRepo.id, paths);
      if (!res.ok) {
        setExplorerError(res.error);
        return;
      }
      setExplorerNotice(
        `Imported ${res.importedCount} markdown file(s) into Documentation.`
      );
      router.refresh();
    });
  }

  function handleDispatchWorkflow(e: React.FormEvent) {
    e.preventDefault();
    if (!exploringRepo || !selectedWorkflow) return;
    setExplorerError(null);
    setExplorerNotice(null);
    startTransition(async () => {
      const res = await dispatchGitHubWorkflowAction(
        exploringRepo.id,
        selectedWorkflow.id,
        dispatchRef,
        dispatchInputs
      );
      if (!res.ok) {
        setExplorerError(res.error);
        return;
      }
      setExplorerNotice(
        `Dispatched "${selectedWorkflow.name}" on branch "${dispatchRef}". Click Re-sync in a few seconds to pull the new run.`
      );
      router.refresh();
    });
  }

  function handleRerun(run: GitHubRunItem, failedOnly: boolean) {
    setMessage(null);
    startTransition(async () => {
      const res = await rerunGitHubWorkflowRunAction(
        run.repository.id,
        run.githubRunId,
        failedOnly
      );
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text: `Triggered ${failedOnly ? "re-run of failed jobs" : "re-run"} for ${run.name} (#${run.runNumber ?? run.githubRunId}). Re-sync to refresh status.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* GitHub OAuth + PAT Connection Bar */}
      {canEdit && (
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <GitBranch className="h-4 w-4 text-foreground" />
                  <h3 className="text-sm font-semibold text-foreground">GitHub Connection</h3>
                  {oauthStatus.connected ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      OAuth{oauthStatus.githubUsername ? ` (@${oauthStatus.githubUsername})` : ""}
                    </span>
                  ) : (
                    <span className="rounded border border-border bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
                      OAuth not connected
                    </span>
                  )}
                  {oauthStatus.patConfigured && (
                    <span className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                      <KeyRound className="h-3 w-3" />
                      PAT Fallback{oauthStatus.patUsername ? ` (@${oauthStatus.patUsername})` : ""}
                    </span>
                  )}
                </div>
                {oauthStatus.oauthConfigured ? (
                  <p className="text-xs text-muted-foreground">
                    {oauthStatus.connected
                      ? "Personal & approved organization repos work via OAuth. If an org blocks OAuth without Org Admin approval (403), save a PAT fallback."
                      : "Authorize GitHub OAuth to import private repositories, or save a PAT fallback for restricted organizations."}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Add <code className="font-mono text-foreground">GITHUB_CLIENT_ID</code> and{" "}
                    <code className="font-mono text-foreground">GITHUB_CLIENT_SECRET</code> to{" "}
                    <code className="font-mono text-foreground">SD-dashboard-BE/.env</code> with callback URL{" "}
                    <code className="font-mono text-foreground">{oauthStatus.callbackUrl}</code>.
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {(oauthStatus.connected || oauthStatus.patConfigured) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleBrowseRepos}
                    disabled={isPending}
                  >
                    {isPending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Browse My Repos
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowPatManager((prev) => !prev)}
                  disabled={isPending}
                >
                  <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                  {oauthStatus.patConfigured ? "Org PAT" : "Add Org PAT"}
                </Button>

                {oauthStatus.connected ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={handleDisconnectOAuth}
                    disabled={isPending}
                  >
                    <Unlink className="mr-1.5 h-3.5 w-3.5" />
                    Disconnect OAuth
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleConnectOAuth}
                    disabled={isPending || !oauthStatus.oauthConfigured}
                  >
                    {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    Connect GitHub
                  </Button>
                )}
              </div>
            </div>

            <div className="collapsible-grid" data-open={showPatManager}>
              <div className="collapsible-inner">
                <div className="mt-4 rounded-lg border border-border/80 bg-muted/25 p-3.5">
                  <p className="mb-2.5 text-xs text-muted-foreground">
                    If an organization (like <span className="font-mono text-foreground">Tapsy-LLC-Org</span>) blocks
                    third-party OAuth apps and you are not an Org Admin, create a{" "}
                    <a
                      href="https://github.com/settings/tokens/new?scopes=repo,workflow,read:org&description=SD-Dashboard"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-foreground underline"
                    >
                      GitHub Personal Access Token
                    </a>{" "}
                    (<code className="font-mono">repo, workflow, read:org</code>) and save it here as a per-user fallback.
                  </p>
                  <form onSubmit={handleSavePat} autoComplete="off" className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      name="gh_pat_fallback"
                      type="text"
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      placeholder="ghp_... or github_pat_..."
                      value={patInput}
                      onChange={(e) => setPatInput(e.target.value)}
                      className="h-8 font-mono text-xs [-webkit-text-security:disc]"
                      required={showPatManager}
                      tabIndex={showPatManager ? 0 : -1}
                    />
                    <Button type="submit" size="sm" className="h-8 shrink-0" disabled={isPending}>
                      Save PAT Fallback
                    </Button>
                    {oauthStatus.patConfigured && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 shrink-0 text-destructive hover:text-destructive"
                        onClick={handleClearPat}
                        disabled={isPending}
                      >
                        Clear PAT
                      </Button>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* OAuth / PAT Accessible Repos Picker */}
      {availableRepos && (
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-sm font-semibold">
              Your Accessible GitHub Repositories ({filteredAvailable.length})
            </CardTitle>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter your repos..."
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent className="max-h-72 divide-y divide-border/60 overflow-y-auto p-0">
            {filteredAvailable.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No matching repositories found.
              </p>
            ) : (
              filteredAvailable.map((repo) => (
                <div
                  key={repo.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs hover:bg-muted/25"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono font-medium text-foreground">
                        {repo.fullName}
                      </span>
                      {repo.isPrivate && (
                        <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          <Lock className="h-2.5 w-2.5" />
                          Private
                        </span>
                      )}
                    </div>
                    {repo.description && (
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {repo.description}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2.5 text-xs"
                    disabled={isPending}
                    onClick={() => handleImportRepo(repo.fullName)}
                  >
                    Import
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Manual URL / Slug Import Bar */}
      {canEdit && (
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-border/60 pb-3.5">
            <CardTitle className="text-sm font-semibold">
              Import Repository by URL or Slug
            </CardTitle>
            <button
              type="button"
              onClick={() => setShowCustomToken((prev) => !prev)}
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {showCustomToken ? "Hide custom token" : "Use one-off PAT"}
            </button>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={handleConnectForm} className="space-y-3">
              <div className="grid gap-3 md:grid-cols-12 md:items-end">
                <div className="space-y-1.5 md:col-span-6">
                  <Label htmlFor="gh-repo" className="text-xs">
                    Repository (owner/repo or URL)
                  </Label>
                  <Input
                    id="gh-repo"
                    placeholder="Tapsy-LLC-Org/Tapsy-backend-Node"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    className="h-9"
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-4">
                  <Label className="text-xs">Link to Project</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Choose option" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AUTO">Auto-create Hub Project</SelectItem>
                      <SelectItem value="NONE">Standalone (no Hub Project)</SelectItem>
                      {projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="md:col-span-2">
                  <Button type="submit" size="sm" className="h-9 w-full" disabled={isPending}>
                    {isPending ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="mr-1.5 h-4 w-4" />
                    )}
                    Import
                  </Button>
                </div>
              </div>

              <div className="collapsible-grid" data-open={showCustomToken}>
                <div className="collapsible-inner space-y-1.5 pt-1">
                  <Label htmlFor="gh-custom-token" className="text-xs">
                    One-off Personal Access Token (optional)
                  </Label>
                  <Input
                    id="gh-custom-token"
                    name="gh_oneoff_pat"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    placeholder="ghp_... (used for this import if org blocks OAuth)"
                    value={customToken}
                    onChange={(e) => setCustomToken(e.target.value)}
                    className="h-8 font-mono text-xs [-webkit-text-security:disc]"
                    tabIndex={showCustomToken ? 0 : -1}
                  />
                </div>
              </div>
            </form>

            {message && (
              <p
                className={`mt-3 rounded-md border px-3 py-2 text-xs ${
                  message.type === "error"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                }`}
              >
                {message.text}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="repos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="repos">Repositories ({repositories.length})</TabsTrigger>
          <TabsTrigger value="actions">Actions Runs ({workflowRuns.length})</TabsTrigger>
          <TabsTrigger value="prs">Pull Requests ({pullRequests.length})</TabsTrigger>
        </TabsList>

        {/* Repositories */}
        <TabsContent value="repos">
          {repositories.length === 0 ? (
            <EmptyState
              icon={GitBranch}
              title="No repositories connected"
              description="Connect GitHub OAuth or save a PAT above to import README, docs/, PRs, and Actions."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {repositories.map((repo) => (
                <Card key={repo.id} className="card-interactive border-border bg-card shadow-2xs">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 truncate font-mono text-sm font-semibold text-foreground hover:underline"
                          >
                            {repo.fullName}
                            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                          </a>
                          {repo.isPrivate && (
                            <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />
                          )}
                          {repo.project && (
                            <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {repo.project.code}
                            </span>
                          )}
                        </div>
                        {repo.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {repo.description}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            onClick={() => handleResync(repo.id)}
                            disabled={isPending}
                            title="Re-sync README, docs/, PRs, and Actions"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => setDeletingRepo(repo)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                      <div className="flex items-center gap-3">
                        <span className="font-mono">{repo.defaultBranch}</span>
                        <span>{repo._count.workflowRuns} runs</span>
                        <span>{repo.openPrCount} open PRs</span>
                        {repo.lastSyncedAt && <span>Synced {formatRelativeTime(repo.lastSyncedAt)}</span>}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => openExplorer(repo)}
                        >
                          <FolderGit2 className="mr-1.5 h-3 w-3" />
                          Docs & Actions
                        </Button>
                        {repo.readmeContent && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setViewingReadme(repo)}
                          >
                            <BookOpen className="mr-1 h-3 w-3" />
                            README
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Actions Runs */}
        <TabsContent value="actions">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-0">
              {workflowRuns.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={PlayCircle}
                    title="No GitHub Actions runs"
                    description="Synced workflow runs will appear here. Open 'Docs & Actions' on any repo to trigger a workflow."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Workflow</TableHead>
                      <TableHead>Repository</TableHead>
                      <TableHead>Branch / SHA</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Started</TableHead>
                      {canEdit && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {workflowRuns.map((run) => (
                      <TableRow key={run.id}>
                        <TableCell>
                          <a
                            href={run.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                          >
                            {run.name}
                            {run.runNumber ? (
                              <span className="font-mono text-xs text-muted-foreground">
                                #{run.runNumber}
                              </span>
                            ) : null}
                          </a>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {run.repository.fullName}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {run.branch ?? "—"}
                          {run.commitSha ? ` (${run.commitSha})` : ""}
                        </TableCell>
                        <TableCell>
                          <RunBadge status={run.status} conclusion={run.conclusion} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatRelativeTime(run.startedAt ?? run.createdAt)}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleRerun(run, false)}
                                disabled={isPending}
                                title="Re-run all jobs"
                              >
                                <RotateCcw className="mr-1 h-3 w-3" />
                                Re-run
                              </Button>
                              {run.status === "completed" && run.conclusion !== "success" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => handleRerun(run, true)}
                                  disabled={isPending}
                                >
                                  Re-run failed
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Pull Requests */}
        <TabsContent value="prs">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-0">
              {pullRequests.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={GitPullRequest}
                    title="No pull requests synced"
                    description="Synced pull requests will appear here."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Repository</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead>Author</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pullRequests.map((pr) => (
                      <TableRow key={pr.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          #{pr.prNumber}
                        </TableCell>
                        <TableCell>
                          <a
                            href={pr.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-foreground hover:underline"
                          >
                            {pr.title}
                          </a>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {pr.repository.fullName}
                        </TableCell>
                        <TableCell>
                          <span className="rounded border border-border bg-muted/50 px-2 py-0.5 text-xs capitalize">
                            {pr.state}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {pr.author ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Repository Explorer Dialog: docs/ + Run Actions + Tech Stack */}
      <Dialog
        open={Boolean(exploringRepo)}
        onOpenChange={(open) => {
          if (!open) setExploringRepo(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {exploringRepo?.fullName} — Docs & Actions
            </DialogTitle>
            <DialogDescription>
              Inspect <code className="font-mono">docs/</code> markdown files, import them to
              Documentation, and run GitHub Actions workflows.
            </DialogDescription>
          </DialogHeader>

          {explorerLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Fetching repository tree, workflows, and branches...
            </div>
          ) : explorerError && !repoDetails ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {explorerError}
            </p>
          ) : repoDetails ? (
            <div className="space-y-4">
              {explorerError && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {explorerError}
                </p>
              )}
              {explorerNotice && (
                <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                  {explorerNotice}
                </p>
              )}

              <Tabs defaultValue="docs" className="space-y-3">
                <TabsList>
                  <TabsTrigger value="docs">
                    Docs ({repoDetails.docFiles.length})
                  </TabsTrigger>
                  <TabsTrigger value="workflows">
                    Run Actions ({repoDetails.workflows.length})
                  </TabsTrigger>
                  <TabsTrigger value="tech">
                    Stack & Branches ({repoDetails.techSignals.length})
                  </TabsTrigger>
                </TabsList>

                {/* Docs tab */}
                <TabsContent value="docs" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Markdown files detected in <code className="font-mono">docs/</code> and repo root.
                    </p>
                    {canEdit && repoDetails.docFiles.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => handleImportDocs()}
                        disabled={isPending}
                      >
                        {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Import All to Documentation
                      </Button>
                    )}
                  </div>

                  {repoDetails.docFiles.length === 0 ? (
                    <p className="rounded-lg border border-border/70 py-8 text-center text-xs text-muted-foreground">
                      No <code className="font-mono">docs/</code> or root Markdown files found.
                    </p>
                  ) : (
                    <div className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
                      {repoDetails.docFiles.map((doc) => (
                        <div
                          key={doc.path}
                          className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate font-mono text-foreground">{doc.path}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() => handlePreviewRepoFile(doc.path)}
                              disabled={isPending}
                            >
                              Preview
                            </Button>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleImportDocs([doc.path])}
                                disabled={isPending}
                              >
                                Import
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* Run Actions tab */}
                <TabsContent value="workflows" className="space-y-4">
                  {repoDetails.workflows.length === 0 ? (
                    <p className="rounded-lg border border-border/70 py-8 text-center text-xs text-muted-foreground">
                      No workflows found in <code className="font-mono">.github/workflows/</code>.
                    </p>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-12">
                      <div className="space-y-1.5 md:col-span-5">
                        <Label className="text-xs">Workflows</Label>
                        <div className="divide-y divide-border/60 rounded-lg border border-border">
                          {repoDetails.workflows.map((wf) => {
                            const active = selectedWorkflow?.id === wf.id;
                            return (
                              <button
                                key={wf.id}
                                type="button"
                                onClick={() => selectWorkflowForDispatch(wf)}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                                  active ? "bg-muted font-medium" : "hover:bg-muted/40"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-foreground">{wf.name}</p>
                                  <p className="truncate font-mono text-[10px] text-muted-foreground">
                                    {wf.path}
                                  </p>
                                </div>
                                {wf.supportsDispatch && (
                                  <span className="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-700">
                                    dispatch
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="md:col-span-7">
                        {selectedWorkflow ? (
                          <form
                            onSubmit={handleDispatchWorkflow}
                            className="space-y-3 rounded-lg border border-border p-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="text-sm font-semibold text-foreground">
                                  {selectedWorkflow.name}
                                </h4>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                  {selectedWorkflow.path}
                                </p>
                              </div>
                              <a
                                href={selectedWorkflow.htmlUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                              >
                                GitHub
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>

                            {!selectedWorkflow.supportsDispatch ? (
                              <p className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
                                This workflow YAML does not declare{" "}
                                <code className="font-mono">workflow_dispatch:</code> under{" "}
                                <code className="font-mono">on:</code>, so GitHub only runs it on
                                git events (push/PR). Add <code className="font-mono">workflow_dispatch:</code>{" "}
                                to trigger it manually.
                              </p>
                            ) : (
                              <>
                                <div className="space-y-1.5">
                                  <Label className="text-xs">Branch / Tag</Label>
                                  <Select value={dispatchRef} onValueChange={setDispatchRef}>
                                    <SelectTrigger className="h-8 text-xs font-mono">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {repoDetails.branches.map((branch) => (
                                        <SelectItem key={branch} value={branch}>
                                          {branch}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>

                                {selectedWorkflow.inputs.map((input) => (
                                  <div key={input.name} className="space-y-1">
                                    <Label className="text-xs">
                                      {input.name}
                                      {input.required ? " *" : ""}
                                      {input.description && (
                                        <span className="ml-1.5 font-normal text-muted-foreground">
                                          — {input.description}
                                        </span>
                                      )}
                                    </Label>
                                    {input.options && input.options.length > 0 ? (
                                      <Select
                                        value={dispatchInputs[input.name] ?? input.options[0]}
                                        onValueChange={(val) =>
                                          setDispatchInputs((prev) => ({
                                            ...prev,
                                            [input.name]: val,
                                          }))
                                        }
                                      >
                                        <SelectTrigger className="h-8 text-xs">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {input.options.map((opt) => (
                                            <SelectItem key={opt} value={opt}>
                                              {opt}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <Input
                                        className="h-8 text-xs"
                                        value={dispatchInputs[input.name] ?? ""}
                                        required={input.required}
                                        onChange={(e) =>
                                          setDispatchInputs((prev) => ({
                                            ...prev,
                                            [input.name]: e.target.value,
                                          }))
                                        }
                                      />
                                    )}
                                  </div>
                                ))}

                                {canEdit && (
                                  <Button type="submit" size="sm" disabled={isPending}>
                                    {isPending ? (
                                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Play className="mr-1.5 h-3.5 w-3.5" />
                                    )}
                                    Run Workflow
                                  </Button>
                                )}
                              </>
                            )}
                          </form>
                        ) : (
                          <p className="rounded-lg border border-border/70 py-8 text-center text-xs text-muted-foreground">
                            Select a workflow on the left to inspect or run it.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </TabsContent>

                {/* Tech & Branches tab */}
                <TabsContent value="tech" className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 rounded-lg border border-border p-3.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Detected Config & Stack Files
                    </h4>
                    {repoDetails.techSignals.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No manifest files detected.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {repoDetails.techSignals.map((sig) => (
                          <button
                            key={sig}
                            type="button"
                            onClick={() => handlePreviewRepoFile(sig)}
                            className="rounded border border-border bg-muted/40 px-2 py-1 font-mono text-[11px] text-foreground hover:bg-muted"
                          >
                            {sig}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 rounded-lg border border-border p-3.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Branches ({repoDetails.branches.length})
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {repoDetails.branches.map((branch) => (
                        <span
                          key={branch}
                          className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                        >
                          {branch}
                        </span>
                      ))}
                    </div>
                  </div>
                </TabsContent>
              </Tabs>

              {previewFile && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-foreground">
                      {previewFile.path}
                    </span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => setPreviewFile(null)}
                    >
                      Close preview
                    </button>
                  </div>
                  <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3.5 font-mono text-xs leading-relaxed text-foreground">
                    {previewFile.content}
                  </pre>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* README Preview Modal */}
      <Dialog
        open={Boolean(viewingReadme)}
        onOpenChange={(open) => {
          if (!open) setViewingReadme(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {viewingReadme?.fullName} — README.md
            </DialogTitle>
            <DialogDescription>Imported into Documentation automatically.</DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground">
            {viewingReadme?.readmeContent}
          </pre>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingRepo)}
        onOpenChange={(open) => {
          if (!open) setDeletingRepo(null);
        }}
        title={`Disconnect ${deletingRepo?.fullName ?? ""}?`}
        description="Removes this repository and its synced Actions runs and PRs from the dashboard."
        confirmLabel="Disconnect"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
