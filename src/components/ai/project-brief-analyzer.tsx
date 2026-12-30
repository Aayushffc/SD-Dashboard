"use client";

import { useState, useTransition } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Server,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  AiFileAttachments,
  type UploadedAiFile,
} from "@/components/ai/ai-file-attachments";
import {
  analyzeProjectBriefAction,
  type ProjectBriefAnalysisResponse,
} from "@/lib/actions/operations";
import type { AiWorkspaceProject } from "@/lib/services/operations";

interface ProjectBriefAnalyzerProps {
  aiConfigured: boolean;
  projects: AiWorkspaceProject[];
  canEdit: boolean;
}

export function ProjectBriefAnalyzer({
  aiConfigured,
  projects,
  canEdit,
}: ProjectBriefAnalyzerProps) {
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [brief, setBrief] = useState("");
  const [clientContext, setClientContext] = useState("");
  const [constraints, setConstraints] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("NONE");
  const [attachedFiles, setAttachedFiles] = useState<UploadedAiFile[]>([]);
  const [analysis, setAnalysis] = useState<ProjectBriefAnalysisResponse | null>(null);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const combinedChars =
    brief.trim().length +
    attachedFiles.reduce((sum, f) => sum + f.extractedText.trim().length, 0);

  function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    if (combinedChars < 15) {
      toast.error("Paste client details / project notes or attach a spec file (min 15 chars).");
      return;
    }

    startTransition(async () => {
      const res = await analyzeProjectBriefAction({
        brief: brief.trim(),
        projectId: selectedProjectId === "NONE" ? null : selectedProjectId,
        clientContext: clientContext.trim() || null,
        constraints: constraints.trim() || null,
        attachedFiles: attachedFiles.map((f) => ({
          name: f.name,
          mimeType: f.mimeType,
          content: f.extractedText,
        })),
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAnalysis(res.data);
    });
  }

  const givenSet = new Set(
    (analysis?.providedTechStack ?? []).map((t) => t.trim().toLowerCase()),
  );
  const recommendedOnly = (analysis?.recommendedTechStack ?? []).filter(
    (item) =>
      item.status !== "requested" &&
      !givenSet.has(item.technology.trim().toLowerCase()),
  );

  return (
    <div className="space-y-8">
      <form onSubmit={handleAnalyze} className="grid gap-8 lg:grid-cols-12">
        {/* Left: Client Brief / Project Details */}
        <div className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-[10px] border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
              <Label htmlFor="project-brief-input" className="text-xs font-medium text-foreground">
                Client Message / Project Details
              </Label>
              <span className="text-[11px] text-muted-foreground">
                Upwork brief, RFP, client chat, or discovery notes
              </span>
            </div>

            <Textarea
              id="project-brief-input"
              rows={10}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Paste an Upwork job description, client requirements message, or project overview (e.g., 'We need a multi-tenant SaaS dashboard in Next.js with Stripe billing, role permissions, and automated email reports')..."
              className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
            />

            <div className="border-t border-border/60 px-4 py-3">
              <AiFileAttachments
                files={attachedFiles}
                onChange={setAttachedFiles}
                disabled={isPending || !canEdit}
                helperText="Attach client RFPs, wireframes/specs PDFs, DOCX, or Markdown briefs"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/25 px-4 py-2.5">
              <span className="font-mono text-[11px] text-muted-foreground">
                {brief.trim().length} chars
                {attachedFiles.length > 0
                  ? ` · ${attachedFiles.length} file${attachedFiles.length === 1 ? "" : "s"}`
                  : ""}
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={!canEdit || !aiConfigured || isPending || combinedChars < 15}
              >
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                Analyze Scope &amp; Stack
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Brief Context */}
        <div className="space-y-4 lg:col-span-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Brief Context
          </h3>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Existing Hub Project (optional)
              </Label>
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs dark:bg-surface-elevated/50 [&>span]:truncate">
                  <SelectValue placeholder="New / prospective project" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">New / Prospective Project</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Client / Source (optional)
              </Label>
              <Input
                value={clientContext}
                onChange={(e) => setClientContext(e.target.value)}
                placeholder="e.g., Upwork · Fintech SaaS MVP"
                className="h-9 bg-card text-xs dark:bg-surface-elevated/50"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Constraints / Preferences (optional)
              </Label>
              <Textarea
                rows={4}
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="e.g., 4-week MVP, low hosting cost, prefer TypeScript + PostgreSQL..."
                className="resize-y bg-card text-xs dark:bg-surface-elevated/50"
              />
            </div>
          </div>
        </div>
      </form>

      {analysis && (
        <section className="space-y-5 border-t border-border/70 pt-6 animate-enter">
          {/* Executive Project Brief (Expanded & Clear) */}
          <div className="rounded-[10px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <FileText className="h-4 w-4 text-brand-text" />
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  {analysis.projectTitle}
                </h2>
                <Badge
                  variant="outline"
                  className={
                    analysis.complexity === "High"
                      ? "border-destructive/40 bg-destructive/10 text-[10.5px] text-destructive"
                      : analysis.complexity === "Low"
                        ? "border-status-success/40 bg-status-success/10 text-[10.5px] text-status-success"
                        : "text-[10.5px] text-muted-foreground"
                  }
                >
                  {analysis.complexity} Complexity
                </Badge>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(analysis.markdownSummary);
                  setCopiedMarkdown(true);
                  setTimeout(() => setCopiedMarkdown(false), 2000);
                }}
              >
                {copiedMarkdown ? (
                  <Check className="mr-1.5 h-3.5 w-3.5 text-status-success" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedMarkdown ? "Copied Brief" : "Copy Brief"}
              </Button>
            </div>

            {analysis.summary && (
              <p className="mt-3 max-w-4xl text-[13.5px] leading-relaxed text-foreground/85">
                {analysis.summary}
              </p>
            )}
          </div>

          {/* Tech Stack Architecture */}
          <div className="overflow-hidden rounded-[10px] border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-brand-text" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Tech Stack
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-muted-foreground">
                  Given:
                </span>
                {analysis.providedTechStack.length > 0 ? (
                  analysis.providedTechStack.map((tech) => (
                    <Badge
                      key={tech}
                      variant="outline"
                      className="border-brand/30 bg-brand-subtle font-mono text-[11px] text-brand-text"
                    >
                      <Check className="mr-1 h-3 w-3" />
                      {tech}
                    </Badge>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">
                    None specified
                  </span>
                )}
              </div>
            </div>

            {recommendedOnly.length === 0 ? (
              <p className="px-4 py-3 text-xs text-muted-foreground">
                Client-specified technologies already cover the core stack.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                <div className="bg-muted/20 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Recommended Additions
                </div>
                <div className="grid gap-2.5 p-4 sm:grid-cols-2">
                  {recommendedOnly.map((item, idx) => (
                    <div
                      key={`${item.category}-${item.technology}-${idx}`}
                      className="rounded-lg border border-border/60 bg-background/50 px-3.5 py-2.5 text-xs transition-colors hover:border-border"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-muted-foreground">
                            {item.category}
                          </span>
                          <span className="font-semibold text-foreground">
                            {item.technology}
                          </span>
                        </div>
                        {item.reason && (
                          <p className="text-[11.5px] leading-snug text-muted-foreground">
                            {item.reason}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Scope of Work & Deliverables + Existing Infra & Client Questions */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: Scope of Work & Action Plan */}
            <div className="overflow-hidden rounded-[10px] border border-border bg-card lg:col-span-7">
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-3.5 w-3.5 text-brand-text" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Scope of Work &amp; Action Plan
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {analysis.actionPlan.length} steps
                </span>
              </div>

              {analysis.actionPlan.length === 0 ? (
                <p className="px-4 py-4 text-xs text-muted-foreground">
                  No deliverables or next steps generated.
                </p>
              ) : (
                <ol className="divide-y divide-border/60">
                  {analysis.actionPlan.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 px-4 py-3 text-xs transition-colors hover:bg-muted/25"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-brand/30 bg-brand-subtle font-mono text-[10.5px] font-semibold text-brand-text">
                        {idx + 1}
                      </span>
                      <span className="pt-0.5 text-[12.5px] leading-relaxed text-foreground/90">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/* Right: Questions for Client + Existing Infra */}
            <div className="space-y-5 lg:col-span-5">
              <div className="overflow-hidden rounded-[10px] border border-border bg-card">
                <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
                  <HelpCircle className="h-3.5 w-3.5 text-brand-text" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Questions for Client
                  </h3>
                </div>
                {analysis.openQuestions.length === 0 ? (
                  <p className="px-4 py-3.5 text-xs text-muted-foreground">
                    No open questions.
                  </p>
                ) : (
                  <ol className="divide-y divide-border/60 text-xs">
                    {analysis.openQuestions.map((q, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 px-4 py-2.5 text-foreground/85">
                        <span className="shrink-0 font-mono text-[10.5px] font-semibold text-muted-foreground">
                          {idx + 1}.
                        </span>
                        <span className="leading-relaxed">{q}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="overflow-hidden rounded-[10px] border border-border bg-card">
                <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3">
                  <Server className="h-3.5 w-3.5 text-brand-text" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Existing Infra
                  </h3>
                </div>
                {analysis.existingInfra.length === 0 ? (
                  <p className="px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
                    No existing infrastructure mentioned — greenfield setup.
                  </p>
                ) : (
                  <ul className="divide-y divide-border/60 text-xs">
                    {analysis.existingInfra.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 px-4 py-2.5 text-foreground/85">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-text" />
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
