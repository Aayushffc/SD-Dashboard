"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Copy,
  HelpCircle,
  Layers,
  ListChecks,
  Loader2,
  Server,
  Sparkles,
  Users,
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
              className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0"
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
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs [&>span]:truncate">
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
                className="h-9 bg-card text-xs"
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
                className="resize-y bg-card text-xs"
              />
            </div>
          </div>
        </div>
      </form>

      {analysis && (
        <section className="space-y-6 border-t border-border/70 pt-6 animate-enter">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">
                  {analysis.projectTitle}
                </h2>
                <Badge
                  variant="outline"
                  className={
                    analysis.deliverySnapshot.complexity === "High"
                      ? "border-destructive/40 bg-destructive/10 text-[10px] text-destructive"
                      : analysis.deliverySnapshot.complexity === "Low"
                        ? "border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-300"
                        : "text-[10px]"
                  }
                >
                  {analysis.deliverySnapshot.complexity} Complexity
                </Badge>
              </div>
              {analysis.summary && (
                <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
                  {analysis.summary}
                </p>
              )}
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

          {/* Tech Stack: Given vs Recommended */}
          <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Tech Stack Architecture
                </h3>
              </div>
              {analysis.providedTechStack.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">Already Given:</span>
                  {analysis.providedTechStack.map((tech) => (
                    <Badge
                      key={tech}
                      variant="outline"
                      className="border-primary/40 bg-primary/10 font-mono text-[10.5px] text-primary"
                    >
                      {tech}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {analysis.recommendedTechStack.length === 0 ? (
              <p className="text-xs text-muted-foreground">No tech stack items returned.</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {analysis.recommendedTechStack.map((item, idx) => (
                  <div
                    key={`${item.category}-${item.technology}-${idx}`}
                    className="space-y-1.5 rounded-lg border border-border/80 bg-background/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {item.category}
                      </span>
                      <Badge
                        variant={item.status === "requested" ? "default" : "secondary"}
                        className="h-4 px-1.5 text-[10px]"
                      >
                        {item.status === "requested" ? "Given" : "Recommended"}
                      </Badge>
                    </div>
                    <p className="font-semibold text-foreground">{item.technology}</p>
                    {item.reason && (
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        {item.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Core Requirements */}
          <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Core Requirements &amp; Deliverables ({analysis.coreRequirements.length})
              </h3>
            </div>

            {analysis.coreRequirements.length === 0 ? (
              <p className="text-xs text-muted-foreground">No requirements extracted.</p>
            ) : (
              <div className="divide-y divide-border/70 rounded-lg border border-border/80">
                {analysis.coreRequirements.map((req, idx) => (
                  <div key={`${req.title}-${idx}`} className="space-y-1 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{req.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {req.category}
                        </Badge>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          req.priority === "Must-Have"
                            ? "border-primary/40 bg-primary/10 text-[10px] text-primary"
                            : "text-[10px] text-muted-foreground"
                        }
                      >
                        {req.priority}
                      </Badge>
                    </div>
                    {req.details && (
                      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                        {req.details}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Integrations, Open Questions & Delivery Snapshot */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2.5 rounded-[10px] border border-border bg-card p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-foreground">
                <Server className="h-3.5 w-3.5 text-primary" />
                <span>Integrations &amp; Infra</span>
              </div>
              {analysis.integrationsAndInfra.length === 0 ? (
                <p className="text-muted-foreground">None specified.</p>
              ) : (
                <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
                  {analysis.integrationsAndInfra.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5 rounded-[10px] border border-border bg-card p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-foreground">
                <HelpCircle className="h-3.5 w-3.5 text-primary" />
                <span>Questions for Client</span>
              </div>
              {analysis.openQuestions.length === 0 ? (
                <p className="text-muted-foreground">No open questions.</p>
              ) : (
                <ul className="list-disc space-y-1.5 pl-4 text-muted-foreground">
                  {analysis.openQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5 rounded-[10px] border border-border bg-card p-4 text-xs">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-foreground">
                <Users className="h-3.5 w-3.5 text-primary" />
                <span>Team &amp; Delivery</span>
              </div>
              {analysis.deliverySnapshot.rolesNeeded.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analysis.deliverySnapshot.rolesNeeded.map((role) => (
                    <Badge key={role} variant="secondary" className="text-[10.5px]">
                      {role}
                    </Badge>
                  ))}
                </div>
              )}
              {analysis.deliverySnapshot.mvpNotes && (
                <p className="leading-relaxed text-muted-foreground">
                  {analysis.deliverySnapshot.mvpNotes}
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
