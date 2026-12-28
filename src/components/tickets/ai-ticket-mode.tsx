"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, GitBranch, Link2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/shared/floating-toast";
import {
  AiFileAttachments,
  type UploadedAiFile,
} from "@/components/ai/ai-file-attachments";
import {
  generateAiTicketsAction,
  linkAiContextAction,
} from "@/lib/actions/operations";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
  GenerateTicketsResponse,
} from "@/lib/services/operations";
import { cn } from "@/lib/utils";
import { TicketResultPanel } from "@/components/tickets/ticket-result-panel";

export function AiTicketMode({
  aiConfigured,
  projects,
  repositories,
  azureConnections,
  canEdit,
}: {
  aiConfigured: boolean;
  projects: AiWorkspaceProject[];
  repositories: AiWorkspaceRepoOption[];
  azureConnections: AiWorkspaceAzureOption[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "NONE");
  const initialProj = projects[0];
  const [selectedRepoIds, setSelectedRepoIds] = useState<string[]>(
    initialProj?.repositories.map((r) => r.id) ??
      (repositories[0] ? [repositories[0].id] : [])
  );
  const [selectedAzureId, setSelectedAzureId] = useState(
    initialProj?.azureConnection?.id ?? azureConnections[0]?.id ?? "NONE"
  );

  const [includeCodeContext, setIncludeCodeContext] = useState(true);
  const [includeDocsContext, setIncludeDocsContext] = useState(true);
  const [includeAzureContext, setIncludeAzureContext] = useState(true);
  const [granularity, setGranularity] = useState<"balanced" | "detailed" | "high_level">(
    "balanced"
  );
  const [requirement, setRequirement] = useState("");
  const [ticketFiles, setTicketFiles] = useState<UploadedAiFile[]>([]);
  const [result, setResult] = useState<GenerateTicketsResponse | null>(null);
  const [resultVersion, setResultVersion] = useState(0);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  function handleProjectChange(nextId: string) {
    setSelectedProjectId(nextId);
    const proj = projects.find((p) => p.id === nextId);
    if (proj) {
      if (proj.repositories.length > 0) {
        setSelectedRepoIds(proj.repositories.map((r) => r.id));
      }
      if (proj.azureConnection?.id) {
        setSelectedAzureId(proj.azureConnection.id);
      }
    }
  }

  function toggleRepo(repoId: string) {
    setSelectedRepoIds((prev) =>
      prev.includes(repoId) ? prev.filter((id) => id !== repoId) : [...prev, repoId]
    );
  }

  function handleLinkPair() {
    if (selectedProjectId === "NONE") {
      toast.error("Pick a Project first to link repositories and an Azure Board.");
      return;
    }
    startTransition(async () => {
      const res = await linkAiContextAction({
        projectId: selectedProjectId,
        repositoryIds: selectedRepoIds,
        azureConnectionId: selectedAzureId === "NONE" ? null : selectedAzureId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Saved link: ${selectedRepoIds.length} repo(s) and Azure Board connected to ${res.projectCode}.`
      );
      router.refresh();
    });
  }

  function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (requirement.trim().length < 5 && ticketFiles.length === 0) {
      toast.error("Describe the requirement or upload at least one reference file.");
      return;
    }
    startTransition(async () => {
      const res = await generateAiTicketsAction({
        requirement,
        projectId: selectedProjectId === "NONE" ? null : selectedProjectId,
        repositoryIds: selectedRepoIds,
        azureConnectionId: selectedAzureId === "NONE" ? null : selectedAzureId,
        includeCodeContext,
        includeDocsContext,
        includeAzureContext,
        ticketGranularity: granularity,
        attachedFiles: ticketFiles.map((f) => ({
          name: f.name,
          mimeType: f.mimeType,
          content: f.extractedText,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setResult(res.data);
      setResultVersion((v) => v + 1);
    });
  }

  return (
    <>
      <form onSubmit={handleGenerate} className="grid gap-8 lg:grid-cols-12">
        {/* Left: Prompt Composer */}
        <div className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-[10px] border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
              <Label htmlFor="ai-req" className="text-xs font-medium text-foreground">
                Requirement Prompt
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {activeProject
                  ? `${activeProject.code} · ${activeProject._count.documents} docs · ${activeProject._count.azureWorkItems} Azure items`
                  : "Exports an Azure Boards-ready CSV"}
              </span>
            </div>

            <Textarea
              id="ai-req"
              rows={8}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="Describe the feature, improvement, or bug fix in plain language (or attach a PRD/spec file below)..."
              className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0"
            />

            <div className="border-t border-border/60 px-4 py-3">
              <AiFileAttachments
                files={ticketFiles}
                onChange={setTicketFiles}
                disabled={isPending || !canEdit}
                helperText="Upload PRDs, architecture specs, PDFs, DOCX, Markdown, or logs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-muted/25 px-4 py-2.5">
              <span className="font-mono text-[11px] text-muted-foreground">
                {selectedRepoIds.length} repo{selectedRepoIds.length === 1 ? "" : "s"}
                {ticketFiles.length > 0 ? ` · ${ticketFiles.length} file${ticketFiles.length === 1 ? "" : "s"}` : ""}
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={
                  isPending ||
                  !aiConfigured ||
                  !canEdit ||
                  (requirement.trim().length < 5 && ticketFiles.length === 0)
                }
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                Generate Tickets
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Context & Generation Configuration Rail */}
        <div className="space-y-5 lg:col-span-4">
          <div className="space-y-3 border-b border-border/70 pb-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace Context
              </h3>
              {canEdit && (
                <button
                  type="button"
                  disabled={isPending || selectedProjectId === "NONE"}
                  onClick={handleLinkPair}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand-text hover:underline disabled:opacity-40"
                >
                  <Link2 className="h-3 w-3" />
                  Save Link
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Project</Label>
                <Select value={selectedProjectId} onValueChange={handleProjectChange}>
                  <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                    <SelectValue placeholder="Choose project" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Custom selection (no Hub Project)</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Azure DevOps Board</Label>
                <Select value={selectedAzureId} onValueChange={setSelectedAzureId}>
                  <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                    <SelectValue placeholder="Choose Azure project" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Azure Board</SelectItem>
                    {azureConnections.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.azureProject} ({a.organization})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-b border-border/70 pb-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Repositories
              </h3>
              {selectedRepoIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedRepoIds([])}
                  className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>

            {repositories.length === 0 ? (
              <p className="text-xs text-muted-foreground">No repositories connected yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {repositories.map((repo) => {
                  const selected = selectedRepoIds.includes(repo.id);
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() => toggleRepo(repo.id)}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors",
                        selected
                          ? "border-brand/40 bg-brand-subtle font-medium text-brand-text"
                          : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                      )}
                    >
                      {selected ? (
                        <Check className="h-3 w-3 shrink-0" />
                      ) : (
                        <GitBranch className="h-3 w-3 shrink-0" />
                      )}
                      <span className="font-mono text-[11px]">{repo.fullName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Generation Options
            </h3>

            <div className="space-y-2 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-foreground/90">
                <input
                  type="checkbox"
                  checked={includeCodeContext}
                  onChange={(e) => setIncludeCodeContext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-brand"
                />
                <span>Use repository code</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-foreground/90">
                <input
                  type="checkbox"
                  checked={includeDocsContext}
                  onChange={(e) => setIncludeDocsContext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-brand"
                />
                <span>Use project docs</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-foreground/90">
                <input
                  type="checkbox"
                  checked={includeAzureContext}
                  onChange={(e) => setIncludeAzureContext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-brand"
                />
                <span>Avoid duplicate Azure tickets</span>
              </label>
            </div>

            <div className="min-w-0 space-y-1.5 pt-1">
              <Label className="text-xs text-muted-foreground">Detail Level</Label>
              <Select
                value={granularity}
                onValueChange={(v) => setGranularity(v as typeof granularity)}
              >
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high_level">Quick Overview</SelectItem>
                  <SelectItem value="balanced">Standard Breakdown</SelectItem>
                  <SelectItem value="detailed">Detailed Tasks</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </form>

      {result && (
        <TicketResultPanel
          key={resultVersion}
          result={result}
          azureConnectionId={selectedAzureId}
          canEdit={canEdit}
        />
      )}
    </>
  );
}
