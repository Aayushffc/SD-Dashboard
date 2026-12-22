"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, Loader2, MinusCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { HairlineList } from "@/components/shared/hairline-list";
import {
  updateUserRoleAction,
  updateWorkspaceSettingsAction,
} from "@/lib/actions/documentation";
import { ROLE_LABELS } from "@/lib/rbac";
import type { UserRole } from "@/lib/domain-types";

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
  };
  users: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    designation: string | null;
    isActive: boolean;
  }[];
  envStatus: {
    githubOAuth: boolean;
    githubToken: boolean;
    azurePat: boolean;
    azureOrg: string | null;
    groqConfigured: boolean;
    groqModel: string;
    smtpConfigured: boolean;
    smtpFrom: string | null;
    teamsWebhookConfigured: boolean;
  };
  isAdmin: boolean;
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
          className="shrink-0 gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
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
  envStatus,
  isAdmin,
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workspaceName, setWorkspaceName] = useState(workspace.workspaceName);
  const [currentPhase, setCurrentPhase] = useState(workspace.currentPhase);
  const [defaultTimezone, setDefaultTimezone] = useState(
    workspace.defaultTimezone || "Asia/Kolkata",
  );
  const [description, setDescription] = useState(workspace.description ?? "");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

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

  function handleRoleChange(userId: string, nextRole: UserRole) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateUserRoleAction(userId, nextRole);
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
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2 text-xs ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 cursor-pointer font-medium opacity-75 hover:opacity-100"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Tabs defaultValue="general" className="space-y-6">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="team">Team &amp; Roles</TabsTrigger>
        </TabsList>

        {/* GENERAL */}
        <TabsContent value="general">
          <form
            onSubmit={handleSaveWorkspace}
            className="max-w-2xl space-y-4 rounded-lg border border-border/60 bg-background p-5"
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
        <TabsContent value="integrations" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
              label="Azure DevOps"
              detail={`AZURE_DEVOPS_PAT${envStatus.azureOrg ? ` · Org: ${envStatus.azureOrg}` : ""}`}
              active={envStatus.azurePat}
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
                    value={user.role}
                    onValueChange={(v) => handleRoleChange(user.id, v as UserRole)}
                    disabled={!isAdmin || isPending}
                  >
                    <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(ROLE_LABELS) as UserRole[]).map((roleKey) => (
                        <SelectItem key={roleKey} value={roleKey}>
                          {ROLE_LABELS[roleKey]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </HairlineList>
        </TabsContent>
      </Tabs>
    </div>
  );
}
