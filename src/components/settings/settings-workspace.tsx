"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Kanban,
  KeyRound,
  Loader2,
  Mail,
  MinusCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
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
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
import { HairlineList } from "@/components/shared/hairline-list";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  createRoleAction,
  deleteRoleAction,
  updateRoleAction,
} from "@/lib/actions/rbac";
import type {
  RbacPermissionGroup,
  RbacRole,
} from "@/lib/services/rbac";
import {
  updateEmailProviderSettingsAction,
  updateUserRoleAction,
  updateWorkspaceSettingsAction,
} from "@/lib/actions/documentation";
import type { EmailProviderOption } from "@/lib/services/documentation";
import {
  getAzureOAuthUrlAction,
  getGitHubOAuthUrlAction,
  removeAzureAccountAction,
  removeGitHubAccountAction,
  saveGitHubPatAction,
} from "@/lib/actions/operations";
import type { AzureOAuthStatus, GitHubOAuthStatus } from "@/lib/services/operations";

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Singapore",
];

interface SettingsWorkspaceProps {
  workspace: {
    workspaceName: string;
    currentPhase: string;
    description: string | null;
    defaultTimezone?: string;
    activeEmailProvider?: EmailProviderOption;
    smtpEnabled?: boolean;
    resendEnabled?: boolean;
  };
  users: {
    id: string;
    name: string;
    email: string;
    roles: { id: string; name: string; isActive: boolean }[];
    designation: string | null;
    isActive: boolean;
  }[];
  roles: RbacRole[];
  permissionGroups: RbacPermissionGroup[];
  envStatus: {
    githubOAuth: boolean;
    githubToken: boolean;
    azureOAuth?: boolean;
    azurePat: boolean;
    azureOrg: string | null;
    groqConfigured: boolean;
    groqModel: string;
    smtpConfigured: boolean;
    smtpFrom: string | null;
    resendConfigured?: boolean;
    resendFrom?: string | null;
    teamsWebhookConfigured: boolean;
  };
  githubOAuth: GitHubOAuthStatus | null;
  azureOAuth?: AzureOAuthStatus | null;
  initialNotice?: string | null;
  initialError?: string | null;
  isAdmin: boolean;
  canManageTeam: boolean;
  canEdit: boolean;
}

function IntegrationRow({
  label,
  detail,
  active,
}: {
  label: string;
  detail: string;
  active: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
      <div className="min-w-0">
        <p className="font-medium text-foreground">{label}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">{detail}</p>
      </div>
      {active ? (
        <Badge
          variant="outline"
          className="shrink-0 gap-1 border-status-success/30 bg-status-success/10 text-status-success"
        >
          <CheckCircle2 className="h-3 w-3" />
          Configured
        </Badge>
      ) : (
        <Badge variant="outline" className="shrink-0 gap-1 text-muted-foreground">
          <MinusCircle className="h-3 w-3" />
          Not set
        </Badge>
      )}
    </div>
  );
}

export function SettingsWorkspace({
  workspace,
  users,
  roles,
  permissionGroups,
  envStatus,
  githubOAuth,
  azureOAuth,
  initialNotice,
  initialError,
  isAdmin,
  canManageTeam,
  canEdit,
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workspaceName, setWorkspaceName] = useState(workspace.workspaceName);
  const [currentPhase, setCurrentPhase] = useState(workspace.currentPhase);
  const [defaultTimezone, setDefaultTimezone] = useState(
    workspace.defaultTimezone || "Asia/Kolkata",
  );
  const [description, setDescription] = useState(workspace.description ?? "");
  const [emailProviderState, setEmailProviderState] = useState<{
    activeEmailProvider: EmailProviderOption;
    smtpEnabled: boolean;
    resendEnabled: boolean;
  }>({
    activeEmailProvider: workspace.activeEmailProvider ?? "NONE",
    smtpEnabled: Boolean(workspace.smtpEnabled),
    resendEnabled: Boolean(workspace.resendEnabled),
  });
  const [patInput, setPatInput] = useState("");
  const [feedback, setFeedback] = useState<ToastMessage | null>(
    initialError
      ? { type: "error", message: initialError }
      : initialNotice
        ? { type: "success", message: initialNotice }
        : null,
  );
  const [backendStatus, setBackendStatus] = useState<{
    state: "idle" | "checking" | "online" | "offline";
    latencyMs?: number;
    detail?: string;
  }>({ state: "idle" });
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RbacRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleActive, setRoleActive] = useState(true);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [deletingRole, setDeletingRole] = useState<RbacRole | null>(null);

  useEffect(() => {
    if (initialNotice || initialError) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [initialNotice, initialError]);

  async function handleWakeBackend() {
    const start = performance.now();
    setBackendStatus({
      state: "checking",
      detail: "Pinging backend /api/health?db=true (Render cold starts may take ~30-50s)...",
    });
    try {
      const res = await fetch(`${backendDocsUrl}/api/health?db=true`, {
        cache: "no-store",
        signal: AbortSignal.timeout(65000),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        setBackendStatus({
          state: "offline",
          latencyMs,
          detail: `HTTP ${res.status} returned from backend.`,
        });
        setFeedback({ type: "error", message: `Backend returned HTTP ${res.status}.` });
        return;
      }
      setBackendStatus({
        state: "online",
        latencyMs,
        detail: `Active & database connected (${latencyMs}ms).`,
      });
      setFeedback({ type: "success", message: `Backend is active (${latencyMs}ms).` });
    } catch (err) {
      setBackendStatus({
        state: "offline",
        detail: err instanceof Error ? err.message : "Unable to reach backend.",
      });
      setFeedback({ type: "error", message: "Backend unreachable or still starting up." });
    }
  }

  function handleConnectGitHubOAuth() {
    setFeedback(null);
    startTransition(async () => {
      const res = await getGitHubOAuthUrlAction("/settings");
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      window.location.href = res.url;
    });
  }

  function handleSaveGitHubPat(e: React.FormEvent) {
    e.preventDefault();
    if (!patInput.trim()) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await saveGitHubPatAction(patInput.trim());
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setPatInput("");
      setFeedback({ type: "success", message: `Connected GitHub PAT (@${res.githubUsername}).` });
      router.refresh();
    });
  }

  function handleRemoveGitHubAccount(accountId: string, username: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await removeGitHubAccountAction(accountId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Removed GitHub connection (@${username}).` });
      router.refresh();
    });
  }

  function handleConnectAzureOAuth() {
    setFeedback(null);
    startTransition(async () => {
      const res = await getAzureOAuthUrlAction("/settings");
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      window.location.href = res.url;
    });
  }

  function handleRemoveAzureAccount(accountId: string, username: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await removeAzureAccountAction(accountId);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Removed Azure account (${username}).` });
      router.refresh();
    });
  }

  function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateWorkspaceSettingsAction({
        workspaceName,
        currentPhase,
        defaultTimezone,
        description,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: "Workspace settings saved." });
      router.refresh();
    });
  }

  function handleEmailProviderUpdate(patch: {
    activeEmailProvider?: EmailProviderOption;
    smtpEnabled?: boolean;
    resendEnabled?: boolean;
  }) {
    if (!isAdmin) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateEmailProviderSettingsAction(patch);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setEmailProviderState(res.workspace);
      setFeedback({
        type: "success",
        message:
          res.workspace.activeEmailProvider === "NONE"
            ? "Email delivery disabled."
            : `Active email provider set to ${res.workspace.activeEmailProvider}.`,
      });
      router.refresh();
    });
  }

  function openCreateRole() {
    setEditingRole(null);
    setRoleName("");
    setRoleDescription("");
    setRoleActive(true);
    setSelectedKeys([]);
    setRoleDialogOpen(true);
  }

  function openEditRole(role: RbacRole) {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description ?? "");
    setRoleActive(role.isActive);
    setSelectedKeys(role.permissionKeys);
    setRoleDialogOpen(true);
  }

  function togglePermission(key: string) {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function handleSaveRole(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const name = roleName.trim();
    const description = roleDescription.trim() || undefined;
    startTransition(async () => {
      const res = editingRole
        ? await updateRoleAction(editingRole.id, {
            name,
            description: description ?? null,
            isActive: roleActive,
            permissionKeys: selectedKeys,
          })
        : await createRoleAction({ name, description, permissionKeys: selectedKeys });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setRoleDialogOpen(false);
      setFeedback({
        type: "success",
        message: editingRole ? `Role "${name}" updated.` : `Role "${name}" created.`,
      });
      router.refresh();
    });
  }

  function handleDeleteRole() {
    if (!deletingRole) return;
    const role = deletingRole;
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteRoleAction(role.id);
      setDeletingRole(null);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: `Role "${role.name}" deleted.` });
      router.refresh();
    });
  }

  function handleRoleChange(userId: string, roleId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateUserRoleAction(userId, [roleId]);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFeedback({ type: "success", message: "User role updated." });
      router.refresh();
    });
  }

  const backendDocsUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, "") || "http://localhost:4000";

  return (
    <div className="space-y-6">
      <FloatingToast toast={feedback} onDismiss={() => setFeedback(null)} />

      <Tabs
        defaultValue={initialNotice || initialError ? "integrations" : "general"}
        className="space-y-6"
      >
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="team">Team &amp; Roles</TabsTrigger>
          {isAdmin ? (
            <TabsTrigger value="roles">Roles &amp; Permissions</TabsTrigger>
          ) : null}
        </TabsList>

        {/* GENERAL */}
        <TabsContent value="general">
          <form
            onSubmit={handleSaveWorkspace}
            className="max-w-2xl space-y-4 rounded-[10px] border border-border bg-card p-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ws-name" className="text-xs text-muted-foreground">
                  Workspace Name
                </Label>
                <Input
                  id="ws-name"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  disabled={!isAdmin || isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-phase" className="text-xs text-muted-foreground">
                  Current Phase
                </Label>
                <Input
                  id="ws-phase"
                  value={currentPhase}
                  onChange={(e) => setCurrentPhase(e.target.value)}
                  disabled={!isAdmin || isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:max-w-xs">
              <Label className="text-xs text-muted-foreground">Default Timezone</Label>
              <Select
                value={defaultTimezone}
                onValueChange={setDefaultTimezone}
                disabled={!isAdmin || isPending}
              >
                <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz} value={tz}>
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-desc" className="text-xs text-muted-foreground">
                Workspace Description
              </Label>
              <Textarea
                id="ws-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!isAdmin || isPending}
              />
            </div>

            {isAdmin && (
              <div className="flex justify-end pt-2">
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            )}
          </form>
        </TabsContent>

        {/* INTEGRATIONS */}
        <TabsContent value="integrations" className="space-y-6">
          {/* Backend Server Status & Wake Up */}
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="font-semibold text-foreground">Backend API Server</span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {backendDocsUrl}
                </span>
                {backendStatus.state === "online" && (
                  <Badge
                    variant="outline"
                    className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                  >
                    Active ({backendStatus.latencyMs}ms)
                  </Badge>
                )}
                {backendStatus.state === "offline" && (
                  <Badge variant="destructive" className="text-[10px]">
                    Offline / Sleeping
                  </Badge>
                )}
                {backendStatus.state === "checking" && (
                  <Badge variant="secondary" className="text-[10px]">
                    Waking up...
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                {backendStatus.detail ||
                  "Render free instances sleep after inactivity. Click below to check status or wake the backend."}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={backendStatus.state === "checking"}
              onClick={handleWakeBackend}
              className="shrink-0"
            >
              {backendStatus.state === "checking" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              Check / Wake Backend
            </Button>
          </div>

          {/* GitHub Multi-Account & Multi-Org Connections */}
          <div className="space-y-3">
            {/* Azure DevOps OAuth Accounts (Microsoft Entra ID) */}
          <div className="space-y-3 border-t border-border/70 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Azure DevOps Accounts (Microsoft Entra ID)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Connect Microsoft / Azure accounts via OAuth to discover Azure DevOps organizations and sync boards without pasting PATs.
                </p>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!azureOAuth?.oauthConfigured || isPending}
                  onClick={handleConnectAzureOAuth}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Azure Account
                </Button>
              )}
            </div>

            {azureOAuth?.accounts && azureOAuth.accounts.length > 0 ? (
              <HairlineList>
                {azureOAuth.accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Kanban className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-mono font-semibold text-foreground">
                          {acc.username}
                        </span>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          OAuth
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>Organizations:</span>
                        {acc.organizations.length > 0 ? (
                          acc.organizations.map((org) => (
                            <Badge key={org} variant="secondary" className="text-[10px]">
                              {org}
                            </Badge>
                          ))
                        ) : (
                          <span>Connected (enter org name in Projects if hidden)</span>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleRemoveAzureAccount(acc.id, acc.username)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </HairlineList>
            ) : (
              <div className="rounded-lg border border-dashed border-border px-4 py-4 text-xs text-muted-foreground">
                No Azure OAuth accounts connected yet.{" "}
                {azureOAuth?.oauthConfigured
                  ? "Click Add Azure Account to sign in with Microsoft."
                  : "Set AZURE_CLIENT_ID and AZURE_CLIENT_SECRET on the backend to enable Azure OAuth."}
                {azureOAuth?.callbackUrl && (
                  <p className="mt-1.5 font-mono text-[11px]">
                    Redirect URI: {azureOAuth.callbackUrl}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-6">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  GitHub Accounts &amp; Organizations
                </h3>
                <p className="text-xs text-muted-foreground">
                  Connect multiple GitHub OAuth accounts or organization PATs to access repositories across organizations.
                </p>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!githubOAuth?.oauthConfigured || isPending}
                  onClick={handleConnectGitHubOAuth}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add GitHub OAuth Account
                </Button>
              )}
            </div>

            {githubOAuth?.accounts && githubOAuth.accounts.length > 0 ? (
              <HairlineList>
                {githubOAuth.accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-mono font-semibold text-foreground">
                          @{acc.username}
                        </span>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {acc.kind === "oauth" ? "OAuth" : "PAT"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>Organizations:</span>
                        {acc.organizations.length > 0 ? (
                          acc.organizations.map((org) => (
                            <Badge key={org} variant="secondary" className="text-[10px]">
                              {org}
                            </Badge>
                          ))
                        ) : (
                          <span>Personal repositories only</span>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleRemoveGitHubAccount(acc.id, acc.username)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </HairlineList>
            ) : (
              <div className="rounded-lg border border-dashed border-border px-4 py-4 text-xs text-muted-foreground">
                No GitHub accounts connected yet. Use{" "}
                <strong className="text-foreground">Add GitHub OAuth Account</strong> or add an
                organization PAT below.
              </div>
            )}

            {canEdit && (
              <form
                onSubmit={handleSaveGitHubPat}
                className="flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/20 p-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2 text-xs text-muted-foreground sm:shrink-0">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Add Org / Account PAT:</span>
                </div>
                <Input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="ghp_... (repo + workflow + read:org)"
                  autoComplete="new-password"
                  className="h-8 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!patInput.trim() || isPending}
                  className="sm:shrink-0"
                >
                  Save PAT
                </Button>
              </form>
            )}
          </div>

          {/* Azure DevOps OAuth Accounts (Microsoft Entra ID) */}
          <div className="space-y-3 border-t border-border/70 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Azure DevOps Accounts (Microsoft Entra ID)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Connect Microsoft / Azure accounts via OAuth to discover Azure DevOps organizations and sync boards without pasting PATs.
                </p>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!azureOAuth?.oauthConfigured || isPending}
                  onClick={handleConnectAzureOAuth}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Azure Account
                </Button>
              )}
            </div>

            {azureOAuth?.accounts && azureOAuth.accounts.length > 0 ? (
              <HairlineList>
                {azureOAuth.accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Kanban className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="font-mono font-semibold text-foreground">
                          {acc.username}
                        </span>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          OAuth
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>Organizations:</span>
                        {acc.organizations.length > 0 ? (
                          acc.organizations.map((org) => (
                            <Badge key={org} variant="secondary" className="text-[10px]">
                              {org}
                            </Badge>
                          ))
                        ) : (
                          <span>Connected (enter org name in Projects if hidden)</span>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        disabled={isPending}
                        onClick={() => handleRemoveAzureAccount(acc.id, acc.username)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </HairlineList>
            ) : (
              <div className="rounded-lg border border-dashed border-border px-4 py-4 text-xs text-muted-foreground">
                No Azure OAuth accounts connected yet.{" "}
                {azureOAuth?.oauthConfigured
                  ? "Click Add Azure Account to sign in with Microsoft."
                  : "Set AZURE_CLIENT_ID and AZURE_CLIENT_SECRET on the backend to enable Azure OAuth."}
                {azureOAuth?.callbackUrl && (
                  <p className="mt-1.5 font-mono text-[11px]">
                    Redirect URI: {azureOAuth.callbackUrl}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-border/70 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold text-foreground">
                    Email Delivery Service
                  </h3>
                  <Badge
                    variant="outline"
                    className={
                      emailProviderState.activeEmailProvider !== "NONE"
                        ? "border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                        : "text-[10px] text-muted-foreground"
                    }
                  >
                    {emailProviderState.activeEmailProvider === "RESEND"
                      ? "Active: Resend"
                      : emailProviderState.activeEmailProvider === "SMTP"
                        ? "Active: SMTP"
                        : "Disabled"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Choose between Resend or SMTP for scheduled updates and release notifications.
                  Providers can only be enabled when server credentials are configured.
                </p>
              </div>
              {!isAdmin && (
                <Badge variant="outline" className="gap-1 text-[11px] text-muted-foreground">
                  <ShieldAlert className="h-3 w-3" />
                  Admin only
                </Badge>
              )}
            </div>

            <HairlineList>
              {/* Resend Email Provider Row */}
              <div className="flex flex-col gap-3 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">Resend Email</span>
                    {!envStatus.resendConfigured ? (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Not available
                      </Badge>
                    ) : emailProviderState.activeEmailProvider === "RESEND" ? (
                      <Badge
                        variant="outline"
                        className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                      >
                        Active Provider
                      </Badge>
                    ) : emailProviderState.resendEnabled ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Enabled
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Disabled
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {envStatus.resendConfigured
                      ? `RESEND_API_KEY set${envStatus.resendFrom ? ` · From: ${envStatus.resendFrom}` : " · Using default sender"}`
                      : "Not available — set RESEND_API_KEY on the backend server to enable"}
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        emailProviderState.activeEmailProvider === "RESEND"
                          ? "default"
                          : "outline"
                      }
                      disabled={
                        isPending ||
                        !envStatus.resendConfigured ||
                        emailProviderState.activeEmailProvider === "RESEND"
                      }
                      onClick={() =>
                        handleEmailProviderUpdate({ activeEmailProvider: "RESEND" })
                      }
                      className="h-8 text-xs"
                    >
                      {emailProviderState.activeEmailProvider === "RESEND"
                        ? "Using Resend"
                        : "Use Resend"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending || !envStatus.resendConfigured}
                      onClick={() =>
                        handleEmailProviderUpdate({
                          resendEnabled: !emailProviderState.resendEnabled,
                        })
                      }
                      className="h-8 text-xs"
                    >
                      {emailProviderState.resendEnabled ? "Disable" : "Enable"}
                    </Button>
                  </div>
                )}
              </div>

              {/* SMTP Email Provider Row */}
              <div className="flex flex-col gap-3 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">SMTP Mailer</span>
                    {!envStatus.smtpConfigured ? (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Not available
                      </Badge>
                    ) : emailProviderState.activeEmailProvider === "SMTP" ? (
                      <Badge
                        variant="outline"
                        className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                      >
                        Active Provider
                      </Badge>
                    ) : emailProviderState.smtpEnabled ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Enabled
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Disabled
                      </Badge>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {envStatus.smtpConfigured
                      ? `SMTP configured${envStatus.smtpFrom ? ` · From: ${envStatus.smtpFrom}` : ""}`
                      : "Not available — set SMTP_HOST, SMTP_USER, and SMTP_PASS on the backend server"}
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        emailProviderState.activeEmailProvider === "SMTP"
                          ? "default"
                          : "outline"
                      }
                      disabled={
                        isPending ||
                        !envStatus.smtpConfigured ||
                        emailProviderState.activeEmailProvider === "SMTP"
                      }
                      onClick={() =>
                        handleEmailProviderUpdate({ activeEmailProvider: "SMTP" })
                      }
                      className="h-8 text-xs"
                    >
                      {emailProviderState.activeEmailProvider === "SMTP"
                        ? "Using SMTP"
                        : "Use SMTP"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending || !envStatus.smtpConfigured}
                      onClick={() =>
                        handleEmailProviderUpdate({
                          smtpEnabled: !emailProviderState.smtpEnabled,
                        })
                      }
                      className="h-8 text-xs"
                    >
                      {emailProviderState.smtpEnabled ? "Disable" : "Enable"}
                    </Button>
                  </div>
                )}
              </div>
            </HairlineList>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-6">
            <p className="text-sm text-muted-foreground">
              Backend environment readiness for repositories, boards, AI, and delivery channels.
            </p>
            <Button variant="outline" size="sm" asChild>
              <a href={`${backendDocsUrl}/docs`} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                API Docs (/docs)
              </a>
            </Button>
          </div>

          <HairlineList>
            <IntegrationRow
              label="Groq AI (Ticket & MOM Generation)"
              detail={`GROQ_API_KEY · Model: ${envStatus.groqModel}`}
              active={envStatus.groqConfigured}
            />
            <IntegrationRow
              label="GitHub OAuth App"
              detail="GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET"
              active={envStatus.githubOAuth}
            />
            <IntegrationRow
              label="GitHub Fallback PAT"
              detail="GITHUB_TOKEN (optional server fallback)"
              active={envStatus.githubToken}
            />
            <IntegrationRow
              label="Azure DevOps OAuth (Microsoft Entra ID)"
              detail="AZURE_CLIENT_ID / AZURE_CLIENT_SECRET"
              active={Boolean(envStatus.azureOAuth)}
            />
            <IntegrationRow
              label="Azure DevOps Fallback PAT"
              detail={`AZURE_DEVOPS_PAT${envStatus.azureOrg ? ` · Org: ${envStatus.azureOrg}` : ""}`}
              active={envStatus.azurePat}
            />
            <IntegrationRow
              label="Email Delivery (Resend)"
              detail={`RESEND_API_KEY${envStatus.resendFrom ? ` · From: ${envStatus.resendFrom}` : ""}`}
              active={Boolean(envStatus.resendConfigured)}
            />
            <IntegrationRow
              label="Email Delivery (SMTP)"
              detail={`SMTP_HOST / SMTP_USER / SMTP_PASS${envStatus.smtpFrom ? ` · From: ${envStatus.smtpFrom}` : ""}`}
              active={envStatus.smtpConfigured}
            />
            <IntegrationRow
              label="Microsoft Teams Default Webhook"
              detail="TEAMS_WEBHOOK_URL (or set per-destination in Scheduler)"
              active={envStatus.teamsWebhookConfigured}
            />
          </HairlineList>
        </TabsContent>

        {/* TEAM & ROLES */}
        <TabsContent value="team" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Manage workspace user roles and access permissions.
          </p>
          <HairlineList>
            {users.map((user) => (
              <div
                key={user.id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{user.name}</span>
                    <Badge
                      variant={user.isActive ? "outline" : "secondary"}
                      className="text-[11px]"
                    >
                      {user.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                    {user.designation ? ` · ${user.designation}` : ""}
                  </p>
                </div>
                <div className="w-full shrink-0 sm:w-44">
                  <Select
                    value={user.roles[0]?.id ?? ""}
                    onValueChange={(v) => handleRoleChange(user.id, v)}
                    disabled={!canManageTeam || isPending}
                  >
                    <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                      <SelectValue placeholder="No role" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={role.id}>
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </HairlineList>
        </TabsContent>

        {/* ROLES & PERMISSIONS */}
        {isAdmin ? (
          <TabsContent value="roles" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Create custom roles and choose which permissions each role grants.
              </p>
              <Button type="button" size="sm" onClick={openCreateRole}>
                <Plus className="h-4 w-4" />
                New role
              </Button>
            </div>
            <HairlineList>
              {roles.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  No roles found.
                </p>
              ) : (
                roles.map((role) => (
                  <div
                    key={role.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {role.name}
                        </span>
                        {role.isSystem ? (
                          <Badge variant="outline" className="text-[11px]">
                            System
                          </Badge>
                        ) : null}
                        <Badge
                          variant={role.isActive ? "outline" : "secondary"}
                          className="text-[11px]"
                        >
                          {role.isActive ? "Active" : "Disabled"}
                        </Badge>
                      </div>
                      {role.description ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {role.description}
                        </p>
                      ) : null}
                      <p className="text-[11px] text-muted-foreground">
                        {role._count.permissions} permission
                        {role._count.permissions === 1 ? "" : "s"} · {role._count.users}{" "}
                        user{role._count.users === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditRole(role)}
                        disabled={isPending}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      {!role.isSystem ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDeletingRole(role)}
                          disabled={isPending}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </HairlineList>

            <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
              <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>
                    {editingRole ? `Edit role: ${editingRole.name}` : "New role"}
                  </DialogTitle>
                  <DialogDescription>
                    Pick the permissions this role grants. Users with this role receive
                    these permissions immediately.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSaveRole} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="role-name" className="text-xs text-muted-foreground">
                      Name
                    </Label>
                    <Input
                      id="role-name"
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="e.g. Release Coordinator"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="role-description" className="text-xs text-muted-foreground">
                      Description
                    </Label>
                    <Textarea
                      id="role-description"
                      value={roleDescription}
                      onChange={(e) => setRoleDescription(e.target.value)}
                      placeholder="What this role is for"
                      maxLength={500}
                      rows={2}
                    />
                  </div>
                  {editingRole ? (
                    <label className="flex items-center gap-2 text-xs text-foreground">
                      <input
                        type="checkbox"
                        checked={roleActive}
                        onChange={(e) => setRoleActive(e.target.checked)}
                        className="h-3.5 w-3.5 accent-current"
                      />
                      Active (disabled roles grant no permissions)
                    </label>
                  ) : null}
                  <div className="space-y-3">
                    <Label className="text-xs text-muted-foreground">Permissions</Label>
                    {permissionGroups.map((group) => (
                      <div key={group.module} className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {group.module}
                        </p>
                        <div className="space-y-1 rounded-md border border-border p-2">
                          {group.permissions.map((permission) => (
                            <label
                              key={permission.key}
                              className="flex cursor-pointer items-start gap-2 rounded px-1 py-1 text-xs hover:bg-muted/50"
                            >
                              <input
                                type="checkbox"
                                checked={selectedKeys.includes(permission.key)}
                                onChange={() => togglePermission(permission.key)}
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-current"
                              />
                              <span className="min-w-0">
                                <span className="block font-mono text-[11px] text-foreground">
                                  {permission.key}
                                </span>
                                {permission.description ? (
                                  <span className="block text-[11px] text-muted-foreground">
                                    {permission.description}
                                  </span>
                                ) : null}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setRoleDialogOpen(false)}
                      disabled={isPending}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={isPending}>
                      {isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : null}
                      {editingRole ? "Save changes" : "Create role"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <ConfirmDialog
              open={Boolean(deletingRole)}
              onOpenChange={(open) => {
                if (!open) setDeletingRole(null);
              }}
              title={`Delete role "${deletingRole?.name ?? ""}"?`}
              description="This cannot be undone. Roles assigned to users cannot be deleted."
              confirmLabel="Delete"
              onConfirm={handleDeleteRole}
              isPending={isPending}
            />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
