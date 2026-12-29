"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, Sparkles } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/shared/floating-toast";
import {
  AiFileAttachments,
  type UploadedAiFile,
} from "@/components/ai/ai-file-attachments";
import { ProjectBriefAnalyzer } from "@/components/ai/project-brief-analyzer";
import {
  generateAiMomAction,
  type GeneratedMomResponse,
} from "@/lib/actions/operations";
import type { AiWorkspaceProject } from "@/lib/services/operations";

interface AiWorkspaceProps {
  aiConfigured: boolean;
  provider: string;
  model: string;
  projects: AiWorkspaceProject[];
  canEdit: boolean;
}

export function AiWorkspace({
  aiConfigured,
  provider,
  model,
  projects,
  canEdit,
}: AiWorkspaceProps) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [momTranscript, setMomTranscript] = useState("");
  const [momTitleHint, setMomTitleHint] = useState("");
  const [momDate, setMomDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [momFiles, setMomFiles] = useState<UploadedAiFile[]>([]);
  const [momResult, setMomResult] = useState<GeneratedMomResponse | null>(null);
  const [copiedMom, setCopiedMom] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "NONE");

  return (
    <Tabs defaultValue="mom" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border">
        <TabsList className="w-auto border-b-0">
          <TabsTrigger value="mom">MOM from Transcript</TabsTrigger>
          <TabsTrigger value="brief">Project Scope &amp; Tech Stack</TabsTrigger>
        </TabsList>

        <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
          {aiConfigured ? `${provider} · ${model}` : "AI Not Configured"}
        </span>
      </div>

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
              className="resize-y rounded-none border-0 bg-transparent px-4 py-3.5 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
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
              <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs dark:bg-surface-elevated/50 [&>span]:truncate">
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
                className="h-9 bg-card text-xs dark:bg-surface-elevated/50"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Meeting Date</Label>
              <Input
                type="date"
                value={momDate}
                onChange={(e) => setMomDate(e.target.value)}
                className="h-9 bg-card text-xs dark:bg-surface-elevated/50"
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

      <TabsContent value="brief" className="space-y-8">
        <ProjectBriefAnalyzer
          aiConfigured={aiConfigured}
          projects={projects}
          canEdit={canEdit}
        />
      </TabsContent>
    </Tabs>
  );
}
