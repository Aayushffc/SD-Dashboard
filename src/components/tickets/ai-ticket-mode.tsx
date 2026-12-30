"use client";

import { useMemo, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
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
import { generateAiTicketsAction } from "@/lib/actions/operations";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
  GenerateTicketsResponse,
} from "@/lib/services/operations";
import { TicketResultPanel } from "@/components/tickets/ticket-result-panel";
import { TicketWorkspaceContext } from "@/components/tickets/ticket-workspace-context";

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
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const initialProj = projects[0] ?? null;
  const [selectedProjectId, setSelectedProjectId] = useState(initialProj?.id ?? "");
  const [selectedRepoIds, setSelectedRepoIds] = useState<string[]>(() =>
    initialProj
      ? repositories.filter((r) => r.projectId === initialProj.id).map((r) => r.id)
      : [],
  );
  const [selectedAzureId, setSelectedAzureId] = useState(() =>
    initialProj
      ? (azureConnections.find((a) => a.projectId === initialProj.id)?.id ?? "NONE")
      : "NONE",
  );

  const [includeCodeContext, setIncludeCodeContext] = useState(true);
  const [includeDocsContext, setIncludeDocsContext] = useState(true);
  const [includeAzureContext, setIncludeAzureContext] = useState(true);
  const [includeEpic, setIncludeEpic] = useState(true);
  const [includeFeature, setIncludeFeature] = useState(true);
  const [includeUserStory, setIncludeUserStory] = useState(true);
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
    const nextRepos = repositories
      .filter((r) => r.projectId === nextId)
      .map((r) => r.id);
    setSelectedRepoIds(nextRepos);
    const nextBoard = azureConnections.find((a) => a.projectId === nextId);
    setSelectedAzureId(nextBoard?.id ?? "NONE");
  }

  function toggleRepo(repoId: string) {
    setSelectedRepoIds((prev) =>
      prev.includes(repoId) ? prev.filter((id) => id !== repoId) : [...prev, repoId]
    );
  }

  function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProjectId) {
      toast.error("Select a Hub Project first.");
      return;
    }
    if (requirement.trim().length < 5 && ticketFiles.length === 0) {
      toast.error("Describe the requirement or upload at least one reference file.");
      return;
    }
    startTransition(async () => {
      const res = await generateAiTicketsAction({
        requirement,
        projectId: selectedProjectId,
        repositoryIds: selectedRepoIds,
        azureConnectionId: selectedAzureId === "NONE" ? null : selectedAzureId,
        includeCodeContext: includeCodeContext && selectedRepoIds.length > 0,
        includeDocsContext,
        includeAzureContext: includeAzureContext && selectedAzureId !== "NONE",
        includeEpic,
        includeFeature,
        includeUserStory,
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
              className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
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
                  !selectedProjectId ||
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
          <TicketWorkspaceContext
            projects={projects}
            selectedProjectId={selectedProjectId}
            onProjectChange={handleProjectChange}
            azureConnections={azureConnections}
            selectedAzureId={selectedAzureId}
            onAzureChange={setSelectedAzureId}
            showRepositories
            repositories={repositories}
            selectedRepoIds={selectedRepoIds}
            onToggleRepo={toggleRepo}
            onClearRepos={() => setSelectedRepoIds([])}
          />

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

            <div className="space-y-1.5 pt-1">
              <Label className="text-xs text-muted-foreground">Hierarchy Levels</Label>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  {
                    label: "Epic",
                    checked: includeEpic,
                    toggle: () => setIncludeEpic((v) => !v),
                  },
                  {
                    label: "Feature",
                    checked: includeFeature,
                    toggle: () => setIncludeFeature((v) => !v),
                  },
                  {
                    label: "User Story",
                    checked: includeUserStory,
                    toggle: () => setIncludeUserStory((v) => !v),
                  },
                ].map((tier) => (
                  <label
                    key={tier.label}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 transition-colors ${
                      tier.checked
                        ? "border-brand/40 bg-brand-subtle text-brand-text"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={tier.checked}
                      onChange={tier.toggle}
                      className="h-3 w-3 accent-brand"
                    />
                    <span>{tier.label}</span>
                  </label>
                ))}
                <span className="inline-flex items-center rounded-md border border-brand/40 bg-brand-subtle px-2 py-1 font-medium text-brand-text">
                  Tasks
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Generates Epic → Feature → User Story → Tasks unless toggled off or excluded in your prompt.
              </p>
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
