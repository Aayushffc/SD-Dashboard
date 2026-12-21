"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Loader2,
  Lock,
  PlayCircle,
  Plus,
  RefreshCw,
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
  connectAndSyncGitHubRepoAction,
  deleteGitHubRepoAction,
  disconnectGitHubOAuthAction,
  fetchAvailableGitHubReposAction,
  getGitHubOAuthUrlAction,
  syncGitHubRepoAction,
} from "@/lib/actions/operations";
import type { GitHubOAuthStatus } from "@/lib/services/operations";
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
  const [projectId, setProjectId] = useState("NONE");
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
      setMessage({ type: "success", text: "GitHub account disconnected." });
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

  function handleImportRepo(targetRepoInput: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await connectAndSyncGitHubRepoAction({
        repoInput: targetRepoInput,
        projectId: projectId === "NONE" ? null : projectId,
        importReadmeToDocs: true,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setRepoInput("");
      setMessage({
        type: "success",
        text: `Synced ${res.fullName} (${res.runsCount} workflow runs, ${res.prsCount} PRs, README imported).`,
      });
      router.refresh();
    });
  }

  function handleConnectForm(e: React.FormEvent) {
    e.preventDefault();
    handleImportRepo(repoInput);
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
        text: `Re-synced ${res.fullName} (${res.runsCount} runs, ${res.prsCount} PRs).`,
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

  return (
    <div className="space-y-6 animate-enter">
      {/* GitHub OAuth Connection Bar */}
      {canEdit && (
        <Card className="border-border bg-card shadow-2xs">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-foreground" />
                <h3 className="text-sm font-semibold text-foreground">GitHub OAuth Connection</h3>
                {oauthStatus.connected ? (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected{oauthStatus.githubUsername ? ` as @${oauthStatus.githubUsername}` : ""}
                  </span>
                ) : (
                  <span className="rounded border border-border bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
                    Not connected
                  </span>
                )}
              </div>
              {oauthStatus.oauthConfigured ? (
                <p className="text-xs text-muted-foreground">
                  {oauthStatus.connected
                    ? "Private and organization repositories you have access to can now be imported directly."
                    : "Authorize GitHub OAuth to import private and organization repositories."}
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
              {oauthStatus.connected ? (
                <>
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
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={handleDisconnectOAuth}
                    disabled={isPending}
                  >
                    <Unlink className="mr-1.5 h-3.5 w-3.5" />
                    Disconnect
                  </Button>
                </>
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
          </CardContent>
        </Card>
      )}

      {/* OAuth Accessible Repos Picker */}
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
          <CardHeader className="border-b border-border/60 pb-3.5">
            <CardTitle className="text-sm font-semibold">
              Import Repository by URL or Slug
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={handleConnectForm} className="grid gap-3 md:grid-cols-12 md:items-end">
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
                    <SelectValue placeholder="Optional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Standalone</SelectItem>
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
              description="Connect GitHub OAuth or import a repository above to pull its README, PRs, and Actions results."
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
                            title="Re-sync README, PRs, and Actions"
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

                      {repo.readmeContent && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => setViewingReadme(repo)}
                        >
                          <BookOpen className="mr-1.5 h-3 w-3" />
                          README
                        </Button>
                      )}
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
                    description="Synced workflow runs will appear here."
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
