"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Kanban, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  connectAndSyncAzureDevOpsAction,
  deleteAzureConnectionAction,
} from "@/lib/actions/operations";
import { formatRelativeTime } from "@/lib/constants";

export interface AzureConnectionItem {
  id: string;
  organization: string;
  azureProject: string;
  lastSyncedAt: Date | string | null;
  workItemCount: number;
  project: { id: string; code: string; name: string };
}

export interface AzureWorkItemEntry {
  id: string;
  externalId: number;
  title: string;
  workItemType: string;
  state: string;
  assignedTo: string | null;
  priority: number | null;
  url: string | null;
  project: { id: string; code: string; name: string };
}

interface AzureWorkspaceProps {
  connections: AzureConnectionItem[];
  workItems: AzureWorkItemEntry[];
  projects: { id: string; code: string; name: string }[];
  hasEnvPat: boolean;
  canEdit: boolean;
}

export function AzureWorkspace({
  connections,
  workItems,
  projects,
  hasEnvPat,
  canEdit,
}: AzureWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [organization, setOrganization] = useState("");
  const [azureProject, setAzureProject] = useState("");
  const [pat, setPat] = useState("");
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [deleting, setDeleting] = useState<AzureConnectionItem | null>(null);

  function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await connectAndSyncAzureDevOpsAction({
        projectId,
        organization,
        azureProject,
        pat: pat || null,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text: res.message ?? `Synced ${res.syncedCount} work items from Azure DevOps.`,
      });
      router.refresh();
    });
  }

  function handleSyncExisting(conn: AzureConnectionItem) {
    setMessage(null);
    startTransition(async () => {
      const res = await connectAndSyncAzureDevOpsAction({
        projectId: conn.project.id,
        organization: conn.organization,
        azureProject: conn.azureProject,
        pat: pat || null,
      });
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      setMessage({
        type: "success",
        text: res.message ?? `Synced ${res.syncedCount} work items.`,
      });
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleting) return;
    startTransition(async () => {
      await deleteAzureConnectionAction(deleting.id);
      setDeleting(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Connect Azure DevOps Card */}
      {canEdit && (
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="border-b border-border/60 pb-3.5">
            <CardTitle className="text-sm font-semibold">
              Connect Azure DevOps Project
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {projects.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Create a{" "}
                <Link href="/projects" className="font-medium text-foreground underline">
                  Project
                </Link>{" "}
                first to link Azure Boards work items.
              </p>
            ) : (
              <form onSubmit={handleConnect} className="grid gap-3 md:grid-cols-12 md:items-end">
                <div className="space-y-1.5 md:col-span-3">
                  <Label className="text-xs">Hub Project</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 md:col-span-3">
                  <Label htmlFor="az-org" className="text-xs">
                    Organization
                  </Label>
                  <Input
                    id="az-org"
                    placeholder="my-org"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    className="h-9"
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="az-proj" className="text-xs">
                    Azure Project
                  </Label>
                  <Input
                    id="az-proj"
                    placeholder="CoreApp"
                    value={azureProject}
                    onChange={(e) => setAzureProject(e.target.value)}
                    className="h-9"
                    required
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="az-pat" className="text-xs">
                    PAT {hasEnvPat ? "(env set)" : "(optional)"}
                  </Label>
                  <Input
                    id="az-pat"
                    type="password"
                    placeholder={hasEnvPat ? "Using env PAT" : "Personal token"}
                    value={pat}
                    onChange={(e) => setPat(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="md:col-span-2">
                  <Button type="submit" size="sm" className="h-9 w-full" disabled={isPending}>
                    {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    Connect &amp; Sync
                  </Button>
                </div>
              </form>
            )}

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

      {/* Linked Connections */}
      {connections.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {connections.map((conn) => (
            <Card key={conn.id} className="border-border bg-card shadow-2xs">
              <CardContent className="flex items-center justify-between gap-3 p-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px]">
                      {conn.project.code}
                    </span>
                    <span className="font-semibold text-foreground">
                      {conn.organization} / {conn.azureProject}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {conn.workItemCount} work items
                    {conn.lastSyncedAt ? ` · synced ${formatRelativeTime(conn.lastSyncedAt)}` : ""}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => handleSyncExisting(conn)}
                      disabled={isPending}
                    >
                      <RefreshCw className="mr-1 h-3 w-3" />
                      Sync
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleting(conn)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Work Items Table */}
      <Card className="border-border bg-card shadow-2xs">
        <CardHeader className="border-b border-border/60 pb-3.5">
          <CardTitle className="text-base font-semibold">
            Synced Azure Boards Work Items ({workItems.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {workItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Kanban}
                title="No Azure work items synced"
                description="Connect an Azure DevOps organization and project above to view work items here."
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Assigned To</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      #{item.externalId}
                    </TableCell>
                    <TableCell className="text-xs">{item.workItemType}</TableCell>
                    <TableCell className="font-medium">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          {item.title}
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      ) : (
                        item.title
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="rounded border border-border bg-muted/50 px-2 py-0.5 text-xs">
                        {item.state}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.project.code}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.assignedTo ?? "Unassigned"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Remove Azure DevOps link?"
        description="Disconnects this Azure DevOps project link."
        confirmLabel="Remove"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
