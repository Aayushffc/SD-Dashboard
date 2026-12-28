"use client";

import { useState, useTransition } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { useToast } from "@/components/shared/floating-toast";
import { generateTemplateTicketsAction } from "@/lib/actions/operations";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  GenerateTicketsResponse,
  RequirementOption,
  RequirementTypeKey,
  TemplateGenerationStrategy,
} from "@/lib/services/operations";
import { TicketResultPanel } from "@/components/tickets/ticket-result-panel";

const REQUIREMENT_TYPES: { value: RequirementTypeKey; label: string }[] = [
  { value: "FUNCTIONAL", label: "Functional" },
  { value: "NON_FUNCTIONAL", label: "Non-Functional" },
  { value: "TECHNICAL", label: "Technical" },
  { value: "SECURITY", label: "Security" },
  { value: "INFRASTRUCTURE", label: "Infrastructure" },
  { value: "INTEGRATION", label: "Integration" },
  { value: "UX_UI", label: "UX / UI" },
];

const PRIORITIES: { value: number; label: string }[] = [
  { value: 1, label: "P1 · Critical" },
  { value: 2, label: "P2 · High" },
  { value: 3, label: "P3 · Medium" },
  { value: 4, label: "P4 · Low" },
];

const STRATEGIES: { value: TemplateGenerationStrategy; label: string }[] = [
  { value: "FULL_TREE", label: "Full Tree (Feature → Story → Tasks)" },
  { value: "STORY_TASKS", label: "Story + Tasks" },
  { value: "SINGLE", label: "Single User Story" },
];

export function TemplateTicketMode({
  projects,
  azureConnections,
  requirements,
  canEdit,
}: {
  projects: AiWorkspaceProject[];
  azureConnections: AiWorkspaceAzureOption[];
  requirements: RequirementOption[];
  canEdit: boolean;
}) {
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [selectedRequirementId, setSelectedRequirementId] = useState("CUSTOM");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [acceptanceCriteria, setAcceptanceCriteria] = useState("");
  const [requirementCode, setRequirementCode] = useState("");
  const [requirementType, setRequirementType] = useState<RequirementTypeKey>("FUNCTIONAL");
  const [priority, setPriority] = useState(2);
  const [strategy, setStrategy] = useState<TemplateGenerationStrategy>("FULL_TREE");

  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "NONE");
  const [selectedAzureId, setSelectedAzureId] = useState(
    projects[0]?.azureConnection?.id ?? azureConnections[0]?.id ?? "NONE"
  );

  const [result, setResult] = useState<GenerateTicketsResponse | null>(null);
  const [resultVersion, setResultVersion] = useState(0);

  function handleRequirementPick(id: string) {
    setSelectedRequirementId(id);
    const req = requirements.find((r) => r.id === id);
    if (!req) {
      setRequirementCode("");
      return;
    }
    setTitle(req.title);
    setDescription(req.description);
    setAcceptanceCriteria(req.acceptanceCriteria ?? "");
    setRequirementCode(req.code);
    setRequirementType(req.type);
    setPriority(Math.min(4, Math.max(1, req.priority)));
    setResult(null);
  }

  function handleProjectChange(nextId: string) {
    setSelectedProjectId(nextId);
    const proj = projects.find((p) => p.id === nextId);
    if (proj?.azureConnection?.id) {
      setSelectedAzureId(proj.azureConnection.id);
    }
  }

  function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) {
      toast.error("Enter a requirement title (min 3 characters).");
      return;
    }
    if (description.trim().length < 5) {
      toast.error("Describe the requirement or scope (min 5 characters).");
      return;
    }
    startTransition(async () => {
      const res = await generateTemplateTicketsAction({
        title,
        description,
        requirementType,
        priority,
        acceptanceCriteria,
        strategy,
        requirementCode: requirementCode.trim() || undefined,
        projectId: selectedProjectId === "NONE" ? null : selectedProjectId,
        azureConnectionId: selectedAzureId === "NONE" ? null : selectedAzureId,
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
        {/* Left: Requirement Composer */}
        <div className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-[10px] border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
              <Label className="text-xs font-medium text-foreground">
                Requirement Details
              </Label>
              <span className="text-[11px] text-muted-foreground">
                Built-in fixed blueprints · no AI used
              </span>
            </div>

            <div className="border-b border-border/60 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs text-muted-foreground">
                  Saved Requirement (optional)
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  Prefills fields from Modules &amp; Roadmap
                </span>
              </div>
              <Select value={selectedRequirementId} onValueChange={handleRequirementPick}>
                <SelectTrigger
                  aria-label="Saved requirement"
                  className="mt-1.5 h-9 w-full min-w-0 bg-card text-xs"
                >
                  <SelectValue placeholder="Pick a saved requirement" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOM">Custom (enter manually)</SelectItem>
                  {requirements.map((req) => (
                    <SelectItem key={req.id} value={req.id}>
                      {req.code} · {req.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {requirements.length === 0 && (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  No saved requirements yet — you can still fill in the fields below.
                </p>
              )}
            </div>

            <div className="border-b border-border/60 px-4 py-3">
              <Label htmlFor="template-title" className="text-xs text-muted-foreground">
                Requirement Title
              </Label>
              <Input
                id="template-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., User login audit log"
                className="mt-1.5 h-9 bg-card text-sm"
              />
            </div>

            <div className="border-b border-border/60 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="template-description" className="text-xs text-muted-foreground">
                  Description / Scope
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  Multiple lines or semicolons become individual scope tasks
                </span>
              </div>
              <Textarea
                id="template-description"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what should be built and the expected behaviour..."
                className="mt-1.5 resize-y bg-card text-sm"
              />
            </div>

            <div className="border-b border-border/60 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="template-ac" className="text-xs text-muted-foreground">
                  Acceptance Criteria (optional)
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  One per line; auto-derived when left blank
                </span>
              </div>
              <Textarea
                id="template-ac"
                rows={3}
                value={acceptanceCriteria}
                onChange={(e) => setAcceptanceCriteria(e.target.value)}
                placeholder="Leave blank to generate Given / When / Then criteria from the description"
                className="mt-1.5 resize-y bg-card font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/25 px-4 py-2.5">
              <span className="font-mono text-[11px] text-muted-foreground">
                {requirementCode ? `${requirementCode} · ` : ""}
                {title.trim().length} title chars · {description.trim().length} scope chars
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={
                  isPending ||
                  !canEdit ||
                  title.trim().length < 3 ||
                  description.trim().length < 5
                }
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                )}
                Generate Tickets
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Template Configuration Rail */}
        <div className="space-y-5 lg:col-span-4">
          <div className="space-y-3 border-b border-border/70 pb-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Template Options
            </h3>

            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Breakdown Structure</Label>
              <Select
                value={strategy}
                onValueChange={(v) => setStrategy(v as TemplateGenerationStrategy)}
              >
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STRATEGIES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Requirement Type</Label>
              <Select
                value={requirementType}
                onValueChange={(v) => setRequirementType(v as RequirementTypeKey)}
              >
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REQUIREMENT_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Priority</Label>
              <Select
                value={String(priority)}
                onValueChange={(v) => setPriority(Number(v))}
              >
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={String(p.value)}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3 border-b border-border/70 pb-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Workspace Context
            </h3>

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

          <p className="text-xs leading-relaxed text-muted-foreground">
            Each requirement type maps to a fixed set of Backend, Frontend, and QA task
            templates. Output is deterministic, uses no AI model, and can be edited, exported
            as CSV, or pushed to Azure DevOps exactly like AI-generated tickets.
          </p>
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
