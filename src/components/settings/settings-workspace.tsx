"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MinusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  updateUserRoleAction,
  updateWorkspaceSettingsAction,
} from "@/lib/actions/documentation";
import { ROLE_LABELS } from "@/lib/rbac";
import type { UserRole } from "@/generated/prisma/enums";

interface SettingsWorkspaceProps {
  workspace: {
    workspaceName: string;
    currentPhase: string;
    description: string | null;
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
    githubToken: boolean;
    azurePat: boolean;
    openAiKey: boolean;
    bedrockConfigured: boolean;
  };
  isAdmin: boolean;
}

function StatusRow({ label, envKey, active }: { label: string; envKey: string; active: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5 text-xs">
      <div>
        <p className="font-medium text-foreground">{label}</p>
        <p className="font-mono text-[11px] text-muted-foreground">{envKey}</p>
      </div>
      {active ? (
        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Configured
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-2 py-0.5 text-muted-foreground">
          <MinusCircle className="h-3 w-3" />
          Not set
        </span>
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
  const [description, setDescription] = useState(workspace.description ?? "");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    startTransition(async () => {
      const res = await updateWorkspaceSettingsAction({
        workspaceName,
        currentPhase,
        description: description || null,
      });
      if (res.ok) {
        setSavedMsg("Settings saved.");
        router.refresh();
      }
    });
  }

  function handleRoleChange(userId: string, role: UserRole) {
    startTransition(async () => {
      await updateUserRoleAction(userId, role);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Workspace Config */}
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="border-b border-border/60 pb-3.5">
            <CardTitle className="text-base font-semibold">Workspace Configuration</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={handleSaveWorkspace} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Workspace Name</Label>
                <Input
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  disabled={!isAdmin}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Current Phase</Label>
                <Input
                  value={currentPhase}
                  onChange={(e) => setCurrentPhase(e.target.value)}
                  disabled={!isAdmin}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Description</Label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={!isAdmin}
                />
              </div>
              {savedMsg && <p className="text-xs text-emerald-700">{savedMsg}</p>}
              {isAdmin && (
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save Configuration
                </Button>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Integration Environment Status */}
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="border-b border-border/60 pb-3.5">
            <CardTitle className="text-base font-semibold">Integration Environment</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border/60 pt-2">
            <StatusRow
              label="GitHub Token (private repos & higher rate limits)"
              envKey="GITHUB_TOKEN"
              active={envStatus.githubToken}
            />
            <StatusRow
              label="Azure DevOps Personal Access Token"
              envKey="AZURE_DEVOPS_PAT"
              active={envStatus.azurePat}
            />
            <StatusRow
              label="OpenAI API Key (AI Intelligence)"
              envKey="OPENAI_API_KEY"
              active={envStatus.openAiKey}
            />
            <StatusRow
              label="AWS Bedrock Model (AI Intelligence)"
              envKey="AWS_BEDROCK_MODEL_ID"
              active={envStatus.bedrockConfigured}
            />
          </CardContent>
        </Card>
      </div>

      {/* Team & Role Access */}
      <Card className="border-border bg-card shadow-2xs">
        <CardHeader className="border-b border-border/60 pb-3.5">
          <CardTitle className="text-base font-semibold">Users &amp; Access</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{u.email}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.designation ?? "—"}
                  </TableCell>
                  <TableCell>
                    {isAdmin ? (
                      <Select
                        value={u.role}
                        onValueChange={(v) => handleRoleChange(u.id, v as UserRole)}
                        disabled={isPending}
                      >
                        <SelectTrigger className="h-8 w-[160px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(ROLE_LABELS).map(([k, label]) => (
                            <SelectItem key={k} value={k}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-xs">{ROLE_LABELS[u.role]}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
