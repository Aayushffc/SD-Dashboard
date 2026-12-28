"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  GitBranch,
  Link2,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HairlineList } from "@/components/shared/hairline-list";
import { useToast } from "@/components/shared/floating-toast";
import {
  AiFileAttachments,
  type UploadedAiFile,
} from "@/components/ai/ai-file-attachments";
import {
  generateAiMomAction,
  generateAiTicketsAction,
  linkAiContextAction,
  pushAiTicketsToAzureAction,
  type GeneratedMomResponse,
  type PushAiTicketsResponse,
  type PushedAzureTicketInfo,
} from "@/lib/actions/operations";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
  GenerateTicketsResponse,
  GeneratedTicketItem,
  TicketLayer,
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
    "Layer",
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
    t.layer ?? "General",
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
  const cls = lower.includes("epic") || lower.includes("feature")
    ? "border-brand/30 bg-brand-subtle text-brand-text"
    : lower.includes("story")
      ? "border-status-info/30 bg-status-info/10 text-status-info"
      : lower.includes("bug")
        ? "border-status-error/30 bg-status-error/10 text-status-error"
        : lower.includes("qa")
          ? "border-status-warning/30 bg-status-warning/10 text-status-warning"
          : "border-border bg-muted/60 text-foreground";

  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {type}
    </span>
  );
}

function LayerBadge({ layer }: { layer?: TicketLayer }) {
  if (!layer || layer === "General") return null;
  const cls =
    layer === "BE"
      ? "border-status-info/30 bg-status-info/10 text-status-info"
      : layer === "FE"
        ? "border-brand/30 bg-brand-subtle text-brand-text"
        : "border-status-warning/30 bg-status-warning/10 text-status-warning";

  return (
    <span className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${cls}`}>
      {layer}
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
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"tickets" | "mom">("tickets");

  // AI MOM Generator state
  const [momTranscript, setMomTranscript] = useState("");
  const [momTitleHint, setMomTitleHint] = useState("");
  const [momDate, setMomDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [momFiles, setMomFiles] = useState<UploadedAiFile[]>([]);
  const [momResult, setMomResult] = useState<GeneratedMomResponse | null>(null);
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
  const [ticketFiles, setTicketFiles] = useState<UploadedAiFile[]>([]);
  const [result, setResult] = useState<GenerateTicketsResponse | null>(null);
  const [tickets, setTickets] = useState<GeneratedTicketItem[]>([]);
  const [ticketFilter, setTicketFilter] = useState<"ALL" | "HIERARCHY" | "BE" | "FE" | "QA">("ALL");
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [isPushingAzure, setIsPushingAzure] = useState(false);
  const [pushedMap, setPushedMap] = useState<Record<string, PushedAzureTicketInfo>>({});
  const [pushSummary, setPushSummary] = useState<PushAiTicketsResponse | null>(null);

  // Ticket detail modal state
  const [activeTicket, setActiveTicket] = useState<GeneratedTicketItem | null>(null);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === "ALL") return tickets;
    if (ticketFilter === "HIERARCHY") {
      return tickets.filter((t) => {
        const type = t.workItemType.toLowerCase();
        return type.includes("feature") || type.includes("story") || type.includes("epic");
      });
    }
    return tickets.filter((t) => (t.layer ?? "General") === ticketFilter);
  }, [tickets, ticketFilter]);

  const layerCounts = useMemo(() => {
    let hierarchy = 0;
    let be = 0;
    let fe = 0;
    let qa = 0;
    for (const t of tickets) {
      const type = t.workItemType.toLowerCase();
      if (type.includes("feature") || type.includes("story") || type.includes("epic")) {
        hierarchy += 1;
      }
      if (t.layer === "BE") be += 1;
      else if (t.layer === "FE") fe += 1;
      else if (t.layer === "QA") qa += 1;
    }
    return { hierarchy, be, fe, qa };
  }, [tickets]);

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
      setTickets(res.data.tickets);
      setPushedMap({});
      setPushSummary(null);
    });
  }

  async function handlePushToAzure() {
    if (selectedAzureId === "NONE") {
      toast.error("Select an Azure DevOps Board in Workspace Context before pushing.");
      return;
    }
    const unpushed = tickets.filter((t) => !pushedMap[t.ref]);
    if (unpushed.length === 0) {
      toast.success("All generated tickets are already pushed to Azure DevOps.");
      return;
    }

    setIsPushingAzure(true);
    try {
      const res = await pushAiTicketsToAzureAction({
        azureConnectionId: selectedAzureId,
        tickets: unpushed.map((t) => ({
          ref: t.ref,
          parentRef: t.parentRef,
          workItemType: t.workItemType,
          layer: t.layer ?? "General",
          title: t.title,
          description: t.description,
          acceptanceCriteria: t.acceptanceCriteria,
          priority: t.priority,
          effort: t.effort,
          tags: t.tags,
          relevantFiles: t.relevantFiles,
        })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      setPushedMap((prev) => {
        const next = { ...prev };
        for (const item of res.data.createdItems) {
          next[item.ref] = item;
        }
        return next;
      });
      setPushSummary((prev) => ({
        ...res.data,
        createdItems: [
          ...(prev?.createdItems ?? []),
          ...res.data.createdItems.filter(
            (item) => !(prev?.createdItems ?? []).some((p) => p.ref === item.ref)
          ),
        ],
      }));
      if (res.data.failedCount > 0) {
        toast.error(
          `Created ${res.data.createdCount} work item(s), ${res.data.failedCount} failed.`
        );
      } else {
        toast.success(
          `Pushed ${res.data.createdCount} ticket(s) to ${res.data.organization}/${res.data.azureProject}.`
        );
      }
      router.refresh();
    } finally {
      setIsPushingAzure(false);
    }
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

  return (
    <div className="space-y-6">
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "tickets" | "mom")}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
          <TabsList className="w-auto border-b-0">
            <TabsTrigger value="tickets">Ticket Generator</TabsTrigger>
            <TabsTrigger value="mom">MOM from Transcript</TabsTrigger>
          </TabsList>

          <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            {aiConfigured ? `${provider} · ${model}` : "AI Not Configured"}
          </span>
        </div>

        {/* Sub-page 1: Ticket Generator */}
        <TabsContent value="tickets" className="space-y-8">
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
                  <p className="text-xs text-muted-foreground">
                    No repositories connected yet.
                  </p>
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

          {/* Generated Tickets Breakdown */}
          {result && (
            <section className="space-y-4 border-t border-border/70 pt-6 animate-enter">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">
                    {tickets.length} Tickets Ready for Export
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Click any row to inspect, edit, or remove it before downloading your CSV.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={tickets.length === 0}
                      >
                        <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                        CSV
                        <ChevronDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem
                        onClick={handleDownloadCsv}
                        className="cursor-pointer gap-2"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download CSV</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => void handleCopyCsv()}
                        className="cursor-pointer gap-2"
                      >
                        {copiedCsv ? (
                          <Check className="h-3.5 w-3.5 text-status-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedCsv ? "Copied CSV" : "Copy CSV"}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handlePushToAzure()}
                    disabled={
                      isPushingAzure ||
                      isPending ||
                      !canEdit ||
                      tickets.length === 0 ||
                      tickets.every((t) => Boolean(pushedMap[t.ref]))
                    }
                  >
                    {isPushingAzure ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isPushingAzure
                      ? "Pushing..."
                      : tickets.length > 0 && tickets.every((t) => Boolean(pushedMap[t.ref]))
                        ? `Pushed (${Object.keys(pushedMap).length})`
                        : "Push to Azure DevOps"}
                  </Button>
                </div>
              </div>

              {pushSummary && pushSummary.createdItems.length > 0 && (
                <div className="space-y-2.5 rounded-[10px] border border-status-success/30 bg-status-success/10 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-status-success">
                      Created {pushSummary.createdItems.length} work item(s) in{" "}
                      {pushSummary.organization}/{pushSummary.azureProject}
                    </p>
                    <span className="text-[11px] text-muted-foreground">
                      Click any ticket number to inspect details
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pushSummary.createdItems.map((item) => {
                      const matched = tickets.find((t) => t.ref === item.ref);
                      return (
                        <button
                          key={item.ref}
                          type="button"
                          onClick={() => {
                            if (matched) setActiveTicket({ ...matched });
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-status-success/35 bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-brand/50 hover:text-brand-text"
                        >
                          <span className="font-mono font-semibold text-status-success">
                            #{item.externalId}
                          </span>
                          <span className="text-muted-foreground">{item.workItemType}</span>
                          <span className="max-w-[180px] truncate">{item.title}</span>
                        </button>
                      );
                    })}
                  </div>
                  {pushSummary.errors.length > 0 && (
                    <p className="text-[11px] text-destructive">
                      Failed items:{" "}
                      {pushSummary.errors.map((e) => `${e.ref} (${e.error})`).join(", ")}
                    </p>
                  )}
                </div>
              )}

              {(result.analysis.summary ||
                result.analysis.affectedModules.length > 0 ||
                result.analysis.duplicateWarnings.length > 0) && (
                <div className="space-y-2.5 text-xs">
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
                          className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-foreground"
                        >
                          {mod}
                        </span>
                      ))}
                    </div>
                  )}

                  {result.analysis.duplicateWarnings.length > 0 && (
                    <div className="rounded-[10px] border border-status-warning/30 bg-status-warning/10 p-3 text-status-warning">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Possible Overlaps with Existing Tickets
                      </p>
                      <ul className="mt-1 list-disc pl-4 text-foreground/85">
                        {result.analysis.duplicateWarnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "ALL" as const, label: `All (${tickets.length})` },
                  { id: "HIERARCHY" as const, label: `Features & Stories (${layerCounts.hierarchy})` },
                  { id: "BE" as const, label: `Backend (${layerCounts.be})` },
                  { id: "FE" as const, label: `Frontend (${layerCounts.fe})` },
                  { id: "QA" as const, label: `QA (${layerCounts.qa})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTicketFilter(f.id)}
                    className={cn(
                      "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      ticketFilter === f.id
                        ? "border-brand/40 bg-brand-subtle text-brand-text"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <HairlineList>
                {filteredTickets.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">
                    No generated items match this filter.
                  </p>
                ) : (
                  filteredTickets.map((ticket) => {
                    const typeLower = ticket.workItemType.toLowerCase();
                    const indentClass =
                      ticketFilter === "ALL"
                        ? typeLower.includes("task") || typeLower.includes("bug")
                          ? ticket.parentRef
                            ? "sm:pl-10"
                            : "sm:pl-6"
                          : typeLower.includes("story") && ticket.parentRef
                            ? "sm:pl-6"
                            : ""
                        : "";

                    return (
                      <button
                        key={ticket.ref}
                        type="button"
                        onClick={() => setActiveTicket({ ...ticket })}
                        className={cn(
                          "group flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/35",
                          indentClass
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <TicketTypeBadge type={ticket.workItemType} />
                            <LayerBadge layer={ticket.layer} />
                            {pushedMap[ticket.ref] && (
                              <span className="inline-flex items-center rounded border border-status-success/35 bg-status-success/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-status-success">
                                #{pushedMap[ticket.ref].externalId}
                              </span>
                            )}
                            <span className="font-mono text-xs font-medium text-muted-foreground">
                              {ticket.ref}
                            </span>
                            {ticket.parentRef && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                ↳ {ticket.parentRef}
                              </span>
                            )}
                            <span className="truncate text-[13.5px] font-medium text-foreground group-hover:text-brand-text">
                              {ticket.title}
                            </span>
                          </div>
                          {ticket.description && (
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              {ticket.description}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-muted-foreground">
                          <span>P{ticket.priority}</span>
                          {ticket.effort !== null && <span>{ticket.effort} pts</span>}
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70 group-hover:text-brand-text" />
                        </div>
                      </button>
                    );
                  })
                )}
              </HairlineList>
            </section>
          )}
        </TabsContent>

        {/* Sub-page 2: AI MOM from Transcript */}
        <TabsContent value="mom" className="space-y-8">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left: Transcript Composer */}
            <div className="space-y-4 lg:col-span-8">
              <div className="overflow-hidden rounded-[10px] border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
                  <Label htmlFor="mom-transcript" className="text-xs font-medium text-foreground">
                    Meeting Transcript
                  </Label>
                  <span className="text-[11px] text-muted-foreground">
                    Teams, Zoom, or Google Meet transcript
                  </span>
                </div>

                <Textarea
                  id="mom-transcript"
                  rows={10}
                  value={momTranscript}
                  onChange={(e) => setMomTranscript(e.target.value)}
                  placeholder="Paste the raw meeting transcript (or upload a .vtt, .srt, .docx, .pdf, or .txt transcript file below)..."
                  className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0"
                />

                <div className="border-t border-border/60 px-4 py-3">
                  <AiFileAttachments
                    files={momFiles}
                    onChange={setMomFiles}
                    disabled={isPending || !canEdit}
                    helperText="Upload Teams/Zoom .vtt, .srt, .docx, .pdf, or .txt transcripts and meeting notes"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/25 px-4 py-2.5">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {momTranscript.trim().length} chars
                    {momFiles.length > 0 ? ` · ${momFiles.length} file${momFiles.length === 1 ? "" : "s"}` : ""}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !canEdit ||
                      !aiConfigured ||
                      isPending ||
                      (momTranscript.trim().length < 20 &&
                        momFiles.reduce((sum, f) => sum + f.extractedText.trim().length, 0) < 20)
                    }
                    onClick={() => {
                      startTransition(async () => {
                        const res = await generateAiMomAction({
                          transcript: momTranscript.trim(),
                          projectId: selectedProjectId === "NONE" ? null : selectedProjectId,
                          meetingTitle: momTitleHint.trim() || null,
                          meetingDate: momDate || null,
                          attachedFiles: momFiles.map((f) => ({
                            name: f.name,
                            mimeType: f.mimeType,
                            content: f.extractedText,
                          })),
                        });
                        if (!res.ok) {
                          toast.error(res.error);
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
              </div>
            </div>

            {/* Right: Meeting Metadata */}
            <div className="space-y-4 lg:col-span-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Meeting Context
              </h3>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Project (optional)</Label>
                  <Select value={selectedProjectId} onValueChange={handleProjectChange}>
                    <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs [&>span]:truncate">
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
                  <Label className="text-xs text-muted-foreground">Meeting Title (optional)</Label>
                  <Input
                    value={momTitleHint}
                    onChange={(e) => setMomTitleHint(e.target.value)}
                    placeholder="e.g., Sprint Planning / Architecture Sync"
                    className="h-9 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Meeting Date</Label>
                  <Input
                    type="date"
                    value={momDate}
                    onChange={(e) => setMomDate(e.target.value)}
                    className="h-9 bg-card text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {momResult && (
            <section className="space-y-3 border-t border-border/70 pt-6 animate-enter">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">{momResult.subject}</h2>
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
                      <Check className="mr-1.5 h-3.5 w-3.5 text-status-success" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {copiedMom ? "Copied" : "Copy MOM"}
                  </Button>
                  <Button type="button" size="sm" onClick={() => router.push("/scheduler")}>
                    Distribute in Scheduler
                  </Button>
                </div>
              </div>

              <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-border bg-card p-5 text-xs leading-relaxed text-foreground">
                {momResult.markdownBody}
              </pre>
            </section>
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
                <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <TicketTypeBadge type={activeTicket.workItemType} />
                    <LayerBadge layer={activeTicket.layer} />
                    {pushedMap[activeTicket.ref] && (
                      <span className="inline-flex items-center gap-1 rounded border border-status-success/35 bg-status-success/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-status-success">
                        #{pushedMap[activeTicket.ref].externalId} · {pushedMap[activeTicket.ref].state}
                      </span>
                    )}
                    <span className="font-mono text-xs text-muted-foreground">
                      {activeTicket.ref}
                    </span>
                    {pushedMap[activeTicket.ref]?.parentExternalId && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        ↳ Parent #{pushedMap[activeTicket.ref].parentExternalId}
                      </span>
                    )}
                  </div>

                  {pushedMap[activeTicket.ref] && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" asChild>
                      <a
                        href={pushedMap[activeTicket.ref].url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink className="mr-1.5 h-3 w-3" />
                        Open in Azure DevOps
                      </a>
                    </Button>
                  )}
                </div>
                <DialogTitle className="text-base">{activeTicket.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  {activeTicket.areaPath} · {activeTicket.iterationPath}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={activeTicket.title}
                    onChange={(e) =>
                      setActiveTicket({ ...activeTicket, title: e.target.value })
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                    <Label className="text-xs">Layer</Label>
                    <Select
                      value={activeTicket.layer ?? "General"}
                      onValueChange={(v) =>
                        setActiveTicket({ ...activeTicket, layer: v as TicketLayer })
                      }
                    >
                      <SelectTrigger className="h-9 w-full min-w-0 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="General">General</SelectItem>
                        <SelectItem value="BE">Backend (BE)</SelectItem>
                        <SelectItem value="FE">Frontend (FE)</SelectItem>
                        <SelectItem value="QA">QA</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Priority (1 to 4)</Label>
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
