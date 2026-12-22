"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderKanban,
  GitBranch,
  Kanban,
  Link2,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  generateAiMomAction,
  generateAiTicketsAction,
  linkAiContextAction,
  type GeneratedMomResponse,
} from "@/lib/actions/operations";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
  GenerateTicketsResponse,
  GeneratedTicketItem,
} from "@/lib/services/operations";
import { cn } from "@/lib/utils";

interface AiWorkspaceProps {
  aiConfigured: boolean;
  provider: string;
  model: string;
  projects: AiWorkspaceProject[];
  repositories: AiWorkspaceRepoOption[];
  azureConnections: AiWorkspaceAzureOption[];
  canEdit: boolean;
}

const STARTER_PROMPTS = [
  {
    label: "New feature across FE & BE",
    text: "Build a notification preferences feature where users can toggle email and Teams alerts per project, including backend API endpoints, database persistence, and frontend settings UI.",
  },
  {
    label: "API & validation hardening",
    text: "Audit existing API routes for missing input validation, error handling, and role checks, and create backend + QA verification tasks.",
  },
  {
    label: "Bug fix + regression QA",
    text: "Investigate sync timeout issues, move long-running imports to background jobs with progress tracking, and add end-to-end test tasks.",
  },
];

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n");
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function buildCsvFromTickets(tickets: GeneratedTicketItem[]): string {
  const headers = [
    "ID",
    "Work Item Type",
    "Title",
    "Description",
    "Acceptance Criteria",
    "Priority",
    "Effort",
    "State",
    "Area Path",
    "Iteration Path",
    "Tags",
    "Parent Ref",
    "Relevant Files",
  ];

  const rows = tickets.map((t) => [
    t.ref,
    t.workItemType,
    t.title,
    t.description,
    t.acceptanceCriteria,
    String(t.priority),
    t.effort !== null ? String(t.effort) : "",
    "New",
    t.areaPath,
    t.iterationPath,
    t.tags,
    t.parentRef,
    t.relevantFiles.join("; "),
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");
}

function TicketTypeBadge({ type }: { type: string }) {
  const lower = type.toLowerCase();
  const cls = lower.includes("epic")
    ? "border-violet-500/30 bg-violet-500/10 text-violet-700"
    : lower.includes("feature")
    ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700"
    : lower.includes("story")
    ? "border-sky-500/30 bg-sky-500/10 text-sky-700"
    : lower.includes("bug")
    ? "border-red-500/30 bg-red-500/10 text-red-700"
    : lower.includes("qa")
    ? "border-amber-500/30 bg-amber-500/10 text-amber-700"
    : "border-border bg-muted/50 text-foreground";

  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {type}
    </span>
  );
}

export function AiWorkspace({
  aiConfigured,
  provider,
  model,
  projects,
  repositories,
  azureConnections,
  canEdit,
}: AiWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"tickets" | "mom" | "connections">("tickets");

  // AI MOM Generator state
  const [momTranscript, setMomTranscript] = useState("");
  const [momTitleHint, setMomTitleHint] = useState("");
  const [momDate, setMomDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [momResult, setMomResult] = useState<GeneratedMomResponse | null>(null);
  const [momError, setMomError] = useState<string | null>(null);
  const [copiedMom, setCopiedMom] = useState(false);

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
  const [error, setError] = useState<string | null>(null);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateTicketsResponse | null>(null);
  const [tickets, setTickets] = useState<GeneratedTicketItem[]>([]);
  const [copiedCsv, setCopiedCsv] = useState(false);

  // Ticket detail modal state
  const [activeTicket, setActiveTicket] = useState<GeneratedTicketItem | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  function handleProjectChange(nextId: string) {
    setSelectedProjectId(nextId);
    setLinkMessage(null);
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
      setError("Pick a Project first to link repositories and an Azure Board.");
      return;
    }
    setError(null);
    setLinkMessage(null);
    startTransition(async () => {
      const res = await linkAiContextAction({
        projectId: selectedProjectId,
        repositoryIds: selectedRepoIds,
        azureConnectionId: selectedAzureId === "NONE" ? null : selectedAzureId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLinkMessage(
        `Saved link: ${selectedRepoIds.length} repo(s) and Azure Board connected to ${res.projectCode}.`
      );
      router.refresh();
    });
  }

  function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLinkMessage(null);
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
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResult(res.data);
      setTickets(res.data.tickets);
    });
  }

  function handleUpdateTicket(updated: GeneratedTicketItem) {
    setTickets((prev) => prev.map((t) => (t.ref === updated.ref ? updated : t)));
    setActiveTicket(null);
  }

  function handleRemoveTicket(ref: string) {
    setTickets((prev) => prev.filter((t) => t.ref !== ref));
    setActiveTicket(null);
  }

  function handleDownloadCsv() {
    if (!result || tickets.length === 0) return;
    const csv = buildCsvFromTickets(tickets);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleCopyCsv() {
    if (tickets.length === 0) return;
    await navigator.clipboard.writeText(buildCsvFromTickets(tickets));
    setCopiedCsv(true);
    setTimeout(() => setCopiedCsv(false), 1800);
  }

  function openProjectInGenerator(proj: AiWorkspaceProject) {
    handleProjectChange(proj.id);
    setActiveTab("tickets");
  }

  return (
    <div className="space-y-6 animate-enter">
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "tickets" | "mom" | "connections")}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <TabsList className="w-auto border-b-0">
            <TabsTrigger value="tickets">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Ticket Generator
            </TabsTrigger>
            <TabsTrigger value="mom">
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              MOM from Transcript
            </TabsTrigger>
            <TabsTrigger value="connections">
              <FolderKanban className="mr-1.5 h-3.5 w-3.5" />
              Project Context
            </TabsTrigger>
          </TabsList>

          <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            {aiConfigured ? `${provider} · ${model}` : "AI Not Configured"}
          </span>
        </div>

        {/* Sub-page 1: Ticket Generator */}
        <TabsContent value="tickets" className="space-y-6">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-6">
              <form onSubmit={handleGenerate} className="space-y-6">
                {/* Step 1: Project & Azure Board */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
                  <div className="space-y-1.5 md:col-span-5">
                    <Label className="text-xs font-medium">Project</Label>
                    <Select value={selectedProjectId} onValueChange={handleProjectChange}>
                      <SelectTrigger className="h-9 w-full text-xs">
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

                  <div className="space-y-1.5 md:col-span-5">
                    <Label className="text-xs font-medium">Azure DevOps Board</Label>
                    <Select value={selectedAzureId} onValueChange={setSelectedAzureId}>
                      <SelectTrigger className="h-9 w-full text-xs">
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

                  {canEdit && (
                    <div className="md:col-span-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-9 w-full text-xs"
                        disabled={isPending || selectedProjectId === "NONE"}
                        onClick={handleLinkPair}
                      >
                        <Link2 className="mr-1.5 h-3.5 w-3.5" />
                        Save Link
                      </Button>
                    </div>
                  )}
                </div>

                {/* Step 2: Multi-Repository Picker (e.g., Backend + Frontend) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium">
                      Repositories ({selectedRepoIds.length} selected — pick Backend, Frontend, or both)
                    </Label>
                    {selectedRepoIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedRepoIds([])}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Clear selection
                      </button>
                    )}
                  </div>

                  {repositories.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                      No GitHub repositories connected yet. Connect a repo on the GitHub page first.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {repositories.map((repo) => {
                        const selected = selectedRepoIds.includes(repo.id);
                        return (
                          <button
                            key={repo.id}
                            type="button"
                            onClick={() => toggleRepo(repo.id)}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-all",
                              selected
                                ? "border-foreground bg-foreground text-background shadow-2xs"
                                : "border-border bg-background text-foreground hover:border-foreground/40"
                            )}
                          >
                            {selected ? (
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            )}
                            <span className="font-mono">{repo.fullName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Step 3: Plain-English Requirement */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="ai-req" className="text-xs font-medium">
                      What do you want to build or fix?
                    </Label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STARTER_PROMPTS.map((sp) => (
                        <button
                          key={sp.label}
                          type="button"
                          onClick={() => setRequirement(sp.text)}
                          className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    id="ai-req"
                    rows={4}
                    value={requirement}
                    onChange={(e) => setRequirement(e.target.value)}
                    placeholder="Describe the feature, improvement, or bug in plain language..."
                    required
                  />
                </div>

                {/* Options Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-5">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeCodeContext}
                        onChange={(e) => setIncludeCodeContext(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-border"
                      />
                      <span>Use repository code</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeDocsContext}
                        onChange={(e) => setIncludeDocsContext(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-border"
                      />
                      <span>Use project docs</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeAzureContext}
                        onChange={(e) => setIncludeAzureContext(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-border"
                      />
                      <span>Avoid duplicate Azure tickets</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Detail level:</span>
                    <Select
                      value={granularity}
                      onValueChange={(v) => setGranularity(v as typeof granularity)}
                    >
                      <SelectTrigger className="h-8 w-40 text-xs">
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

                {error && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {error}
                  </p>
                )}
                {linkMessage && (
                  <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                    {linkMessage}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {activeProject
                      ? `${activeProject.name}: ${activeProject._count.documents} docs, ${activeProject._count.azureWorkItems} Azure items`
                      : "Generates an Azure Boards-ready CSV without modifying your board directly."}
                  </span>
                  <Button type="submit" disabled={isPending || !aiConfigured || !canEdit}>
                    {isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="mr-2 h-4 w-4" />
                    )}
                    Generate Tickets
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Generated Tickets Breakdown */}
          {result && (
            <div className="space-y-4 animate-enter">
              <Card className="border-border bg-card shadow-2xs">
                <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold">
                      {tickets.length} Tickets Ready for Export
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Click any ticket below to inspect, edit, or remove it before downloading your CSV.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={handleCopyCsv}>
                      {copiedCsv ? (
                        <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {copiedCsv ? "Copied" : "Copy CSV"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleDownloadCsv}
                      disabled={tickets.length === 0}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download CSV
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-4 text-xs">
                  {result.analysis.summary && (
                    <p className="leading-relaxed text-foreground/90">
                      {result.analysis.summary}
                    </p>
                  )}

                  {result.analysis.affectedModules.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground">Areas:</span>
                      {result.analysis.affectedModules.map((mod) => (
                        <span
                          key={mod}
                          className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-foreground"
                        >
                          {mod}
                        </span>
                      ))}
                    </div>
                  )}

                  {result.analysis.duplicateWarnings.length > 0 && (
                    <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-amber-900">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Possible Overlaps with Existing Tickets
                      </p>
                      <ul className="mt-1 list-disc pl-4">
                        {result.analysis.duplicateWarnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Interactive Work-Item Cards */}
              <div className="grid gap-3 md:grid-cols-2">
                {tickets.map((ticket) => (
                  <button
                    key={ticket.ref}
                    type="button"
                    onClick={() => setActiveTicket({ ...ticket })}
                    className="group flex flex-col justify-between rounded-xl border border-border bg-card p-4 text-left shadow-2xs transition-all hover:border-foreground/35 hover:shadow-xs"
                  >
                    <div className="w-full space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <TicketTypeBadge type={ticket.workItemType} />
                          <span className="font-mono text-xs font-medium text-muted-foreground">
                            {ticket.ref}
                          </span>
                          {ticket.parentRef && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              ↳ {ticket.parentRef}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                          <span>P{ticket.priority}</span>
                          {ticket.effort !== null && <span>{ticket.effort} pts</span>}
                        </div>
                      </div>

                      <h4 className="text-sm font-semibold leading-snug text-foreground group-hover:underline">
                        {ticket.title}
                      </h4>

                      {ticket.description && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {ticket.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex w-full items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                      <span className="truncate">
                        {ticket.relevantFiles.length > 0
                          ? `${ticket.relevantFiles.length} linked file(s)`
                          : ticket.areaPath}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        Inspect
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* Sub-page 2: AI MOM from Transcript */}
        <TabsContent value="mom" className="space-y-6">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Project Context (optional)</Label>
                  <Select value={selectedProjectId} onValueChange={handleProjectChange}>
                    <SelectTrigger className="h-9 w-full min-w-0 text-xs [&>span]:truncate">
                      <SelectValue placeholder="Choose project" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">General / No Project</SelectItem>
                      {projects.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Meeting Title (optional)</Label>
                  <Input
                    value={momTitleHint}
                    onChange={(e) => setMomTitleHint(e.target.value)}
                    placeholder="e.g., Sprint Planning / Architecture Sync"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Meeting Date</Label>
                  <Input
                    type="date"
                    value={momDate}
                    onChange={(e) => setMomDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Meeting Transcript</Label>
                <Textarea
                  rows={8}
                  value={momTranscript}
                  onChange={(e) => setMomTranscript(e.target.value)}
                  placeholder="Paste the raw meeting transcript (Teams / Zoom / Google Meet)..."
                  className="text-xs"
                />
              </div>

              {momError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{momError}</p>
              )}

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canEdit || !aiConfigured || isPending || momTranscript.trim().length < 20}
                  onClick={() => {
                    setMomError(null);
                    startTransition(async () => {
                      const res = await generateAiMomAction({
                        transcript: momTranscript.trim(),
                        projectId: selectedProjectId === "NONE" ? null : selectedProjectId,
                        meetingTitle: momTitleHint.trim() || null,
                        meetingDate: momDate || null,
                      });
                      if (!res.ok) {
                        setMomError(res.error);
                        return;
                      }
                      setMomResult(res.data);
                    });
                  }}
                >
                  {isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Generate Detailed MOM
                </Button>
              </div>
            </CardContent>
          </Card>

          {momResult && (
            <Card className="border-border bg-card shadow-2xs">
              <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                <div>
                  <CardTitle className="text-base">{momResult.subject}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Attendees: {momResult.attendees.join(", ") || "Not detected"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(momResult.markdownBody);
                      setCopiedMom(true);
                      setTimeout(() => setCopiedMom(false), 2000);
                    }}
                  >
                    {copiedMom ? (
                      <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {copiedMom ? "Copied" : "Copy MOM"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => router.push("/scheduler")}
                  >
                    Distribute in Scheduler
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-4 text-xs leading-relaxed">
                  {momResult.markdownBody}
                </pre>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Sub-page 3: Project Context Overview */}
        <TabsContent value="connections">
          {projects.length === 0 ? (
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="p-8 text-center text-xs text-muted-foreground">
                No Hub Projects yet. Import a GitHub repository or Azure DevOps project first.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {projects.map((proj) => (
                <Card key={proj.id} className="border-border bg-card shadow-2xs">
                  <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-muted-foreground">
                          {proj.code}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {proj._count.documents} docs · {proj._count.azureWorkItems} Azure items
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-foreground">{proj.name}</h3>
                      {proj.description && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {proj.description}
                        </p>
                      )}

                      <div className="space-y-1.5 pt-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                          {proj.repositories.length === 0 ? (
                            <span className="text-muted-foreground">No GitHub repos linked</span>
                          ) : (
                            proj.repositories.map((r) => (
                              <span
                                key={r.id}
                                className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px]"
                              >
                                {r.fullName}
                              </span>
                            ))
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <Kanban className="h-3.5 w-3.5" />
                          {proj.azureConnection ? (
                            <span className="text-foreground">
                              {proj.azureConnection.organization} /{" "}
                              {proj.azureConnection.azureProject}
                            </span>
                          ) : (
                            <span>No Azure Board linked</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border/60 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 w-full text-xs"
                        onClick={() => openProjectInGenerator(proj)}
                      >
                        <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        Use in Ticket Generator
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Ticket Detail & Inline Edit Modal */}
      <Dialog
        open={Boolean(activeTicket)}
        onOpenChange={(open) => {
          if (!open) setActiveTicket(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          {activeTicket && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <TicketTypeBadge type={activeTicket.workItemType} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {activeTicket.ref}
                  </span>
                  {activeTicket.parentRef && (
                    <span className="font-mono text-xs text-muted-foreground">
                      Parent: {activeTicket.parentRef}
                    </span>
                  )}
                </div>
                <DialogTitle className="pt-1 text-base">{activeTicket.title}</DialogTitle>
                <DialogDescription>
                  Review or adjust fields before exporting your Azure Boards CSV.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={activeTicket.title}
                    onChange={(e) =>
                      setActiveTicket({ ...activeTicket, title: e.target.value })
                    }
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Type</Label>
                    <Input
                      value={activeTicket.workItemType}
                      onChange={(e) =>
                        setActiveTicket({ ...activeTicket, workItemType: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Priority (1–4)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={4}
                      value={activeTicket.priority}
                      onChange={(e) =>
                        setActiveTicket({
                          ...activeTicket,
                          priority: Math.min(4, Math.max(1, Number(e.target.value) || 2)),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Effort / Points</Label>
                    <Input
                      type="number"
                      min={0}
                      value={activeTicket.effort ?? ""}
                      onChange={(e) =>
                        setActiveTicket({
                          ...activeTicket,
                          effort: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Description</Label>
                  <Textarea
                    rows={4}
                    value={activeTicket.description}
                    onChange={(e) =>
                      setActiveTicket({ ...activeTicket, description: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Acceptance Criteria</Label>
                  <Textarea
                    rows={4}
                    className="font-mono text-xs"
                    value={activeTicket.acceptanceCriteria}
                    onChange={(e) =>
                      setActiveTicket({
                        ...activeTicket,
                        acceptanceCriteria: e.target.value,
                      })
                    }
                  />
                </div>

                {activeTicket.relevantFiles.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5 text-xs">
                      <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
                      Referenced Code Files
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTicket.relevantFiles.map((file) => (
                        <span
                          key={file}
                          className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-foreground"
                        >
                          {file}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex items-center justify-between sm:justify-between">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => handleRemoveTicket(activeTicket.ref)}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Remove Ticket
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTicket(null)}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleUpdateTicket(activeTicket)}
                  >
                    Save Changes
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
