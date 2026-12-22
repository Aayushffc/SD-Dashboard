"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import {
  addManualChangeAction,
  collectChangesAction,
  decideReleaseApprovalAction,
  deleteChangeAction,
  generateReleaseNotesAction,
  publishReleaseAction,
  retryPublicationAction,
  submitReleaseReviewAction,
  updateChangeAction,
  updateReleaseAction,
  updateReleaseNoteAction,
} from "@/lib/actions/releases";
import type {
  DeploymentState,
  ReleaseChangeCategory,
  ReleaseDetailRecord,
  ReleaseNoteAudience,
  ReleaseNoteVisibility,
  ReleasesWorkspaceData,
} from "@/lib/services/releases";

const CATEGORY_OPTIONS: Array<{ value: ReleaseChangeCategory; label: string }> = [
  { value: "NEW_FEATURES", label: "New Features" },
  { value: "IMPROVEMENTS", label: "Improvements" },
  { value: "BUG_FIXES", label: "Bug Fixes" },
  { value: "PERFORMANCE", label: "Performance" },
  { value: "SECURITY", label: "Security" },
  { value: "INFRASTRUCTURE", label: "Infrastructure" },
  { value: "BREAKING_CHANGES", label: "Breaking Changes" },
  { value: "DEPRECATED", label: "Deprecated" },
  { value: "KNOWN_ISSUES", label: "Known Issues" },
  { value: "INTERNAL_CHANGES", label: "Internal Changes" },
];

const AUDIENCE_OPTIONS: Array<{ value: ReleaseNoteAudience; label: string }> = [
  { value: "INTERNAL", label: "Internal Engineering" },
  { value: "TECHNICAL", label: "Technical" },
  { value: "BUSINESS", label: "Stakeholders" },
  { value: "USER_FACING", label: "Public / Customer" },
  { value: "EXECUTIVE", label: "Executive Summary" },
];

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ReleaseDetailWorkspace({
  release,
  workspace,
  canEdit,
  canApprove,
}: {
  release: ReleaseDetailRecord;
  workspace: ReleasesWorkspaceData;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState("notes");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  // Notes editor state
  const [selectedAudience, setSelectedAudience] = useState<ReleaseNoteAudience>(
    release.notes[0]?.audience ?? "INTERNAL",
  );
  const currentNote = useMemo(
    () =>
      release.notes.find((n) => n.audience === selectedAudience) ??
      release.notes[0] ??
      null,
    [release.notes, selectedAudience],
  );

  const [noteTitle, setNoteTitle] = useState(currentNote?.title ?? "");
  const [noteSummary, setNoteSummary] = useState(currentNote?.summary ?? "");
  const [noteMarkdown, setNoteMarkdown] = useState(currentNote?.markdownContent ?? "");
  const [customInstructions, setCustomInstructions] = useState("");

  // Manual change dialog
  const [manualOpen, setManualOpen] = useState(false);
  const [chgTitle, setChgTitle] = useState("");
  const [chgDesc, setChgDesc] = useState("");
  const [chgCat, setChgCat] = useState<ReleaseChangeCategory>("IMPROVEMENTS");
  const [chgVis, setChgVis] = useState<ReleaseNoteVisibility>("INTERNAL_ONLY");

  // Publish state
  const [pubChangelog, setPubChangelog] = useState(true);
  const [pubGitHub, setPubGitHub] = useState(Boolean(release.repository));
  const [pubDestIds, setPubDestIds] = useState<string[]>([]);
  const [approvalComment, setApprovalComment] = useState("");

  const projectDestinations = useMemo(
    () =>
      workspace.destinations.filter(
        (d) => !d.project || d.project.id === release.project.id,
      ),
    [workspace.destinations, release.project.id],
  );

  function syncNoteFields(note: ReleaseDetailRecord["notes"][number] | null) {
    setNoteTitle(note?.title ?? "");
    setNoteSummary(note?.summary ?? "");
    setNoteMarkdown(note?.markdownContent ?? "");
  }

  function handleCollectChanges() {
    setFeedback(null);
    startTransition(async () => {
      const res = await collectChangesAction(release.id, {
        headRef: release.sourceBranch,
        includeGitHub: true,
        includeAzure: true,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Collection failed." });
        return;
      }
      setFeedback({ type: "success", message: "Collected changes from GitHub & Azure Boards." });
      router.refresh();
    });
  }

  function handleAddManualChange(e: React.FormEvent) {
    e.preventDefault();
    if (!chgTitle.trim()) return;
    startTransition(async () => {
      const res = await addManualChangeAction(release.id, {
        title: chgTitle.trim(),
        description: chgDesc.trim() || null,
        category: chgCat,
        visibility: chgVis,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to add change." });
        return;
      }
      setManualOpen(false);
      setChgTitle("");
      setChgDesc("");
      router.refresh();
    });
  }

  function handleGenerateNotes() {
    setFeedback(null);
    startTransition(async () => {
      const res = await generateReleaseNotesAction(release.id, {
        audience: selectedAudience,
        customInstructions: customInstructions.trim() || null,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to generate notes." });
        return;
      }
      setFeedback({ type: "success", message: "Release notes generated." });
      router.refresh();
    });
  }

  function handleSaveNote() {
    if (!currentNote || !noteMarkdown.trim()) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await updateReleaseNoteAction(release.id, currentNote.id, {
        title: noteTitle.trim() || currentNote.title,
        summary: noteSummary.trim(),
        markdownContent: noteMarkdown,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to save note." });
        return;
      }
      setFeedback({ type: "success", message: "Saved release notes." });
      router.refresh();
    });
  }

  function handlePublish() {
    setFeedback(null);
    startTransition(async () => {
      const res = await publishReleaseAction(release.id, {
        audience: currentNote?.audience ?? selectedAudience,
        publishToChangelog: pubChangelog,
        publishToGitHub: pubGitHub,
        destinationIds: pubDestIds,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Publishing failed." });
        return;
      }
      setFeedback({ type: "success", message: "Publishing triggered across selected destinations." });
      router.refresh();
    });
  }

  function handleDecideApproval(decision: "APPROVED" | "CHANGES_REQUESTED") {
    startTransition(async () => {
      const res = await decideReleaseApprovalAction(release.id, {
        decision,
        comment: approvalComment.trim() || null,
        noteId: currentNote?.id ?? null,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to record decision." });
        return;
      }
      setApprovalComment("");
      setFeedback({ type: "success", message: `Decision recorded: ${decision}.` });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Button size="sm" variant="outline" asChild>
            <Link href="/releases">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              All Releases
            </Link>
          </Button>
          <Badge variant="outline" className="font-mono">
            {release.project.code} · {release.version}
          </Badge>
          <Badge variant="secondary">{release.environment}</Badge>
          <Badge variant="outline">{release.status.replace(/_/g, " ")}</Badge>
          {release.sourceBranch && (
            <span className="font-mono">branch: {release.sourceBranch}</span>
          )}
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <Select
              value={release.deploymentStatus}
              onValueChange={(v) =>
                startTransition(async () => {
                  await updateReleaseAction(release.id, {
                    deploymentStatus: v as DeploymentState,
                  });
                  router.refresh();
                })
              }
            >
              <SelectTrigger className="w-40 min-w-0 [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NOT_DEPLOYED">Not Deployed</SelectItem>
                <SelectItem value="DEPLOYING">Deploying</SelectItem>
                <SelectItem value="DEPLOYED">Deployed</SelectItem>
                <SelectItem value="FAILED">Deploy Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="notes">Release Notes</TabsTrigger>
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="publish">Publish</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        {/* TAB 1: Release Notes Editor & AI Generator */}
        <TabsContent value="notes" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-card p-4">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Audience</Label>
                <Select
                  value={selectedAudience}
                  onValueChange={(v) => {
                    const aud = v as ReleaseNoteAudience;
                    setSelectedAudience(aud);
                    const matched = release.notes.find((n) => n.audience === aud) ?? null;
                    syncNoteFields(matched);
                  }}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUDIENCE_OPTIONS.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">AI Instructions (optional)</Label>
                <Input
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="e.g. Highlight breaking API changes..."
                />
              </div>
            </div>
            {canEdit && (
              <Button size="sm" disabled={isPending} onClick={handleGenerateNotes}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                {currentNote ? "Regenerate with AI" : "Generate Release Notes"}
              </Button>
            )}
          </div>

          {!currentNote ? (
            <EmptySection
              icon={Sparkles}
              title="No release notes generated yet"
              description="Collect changes or click Generate Release Notes above to produce structured Markdown notes."
              action={
                canEdit ? (
                  <Button size="sm" disabled={isPending} onClick={handleGenerateNotes}>
                    Generate Release Notes
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4 rounded-lg border border-border bg-card p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Summary</Label>
                  <Input
                    value={noteSummary}
                    onChange={(e) => setNoteSummary(e.target.value)}
                    disabled={!canEdit}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">
                    Markdown Release Notes (v{currentNote.versionNumber})
                  </Label>
                  {currentNote.isApproved && (
                    <Badge variant="outline" className="text-[10px] text-emerald-600">
                      Approved
                    </Badge>
                  )}
                </div>
                <Textarea
                  rows={16}
                  value={noteMarkdown}
                  onChange={(e) => setNoteMarkdown(e.target.value)}
                  className="font-mono text-xs"
                  disabled={!canEdit}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <Button size="sm" disabled={isPending} onClick={handleSaveNote}>
                      <Save className="mr-1.5 h-3.5 w-3.5" />
                      Save Changes
                    </Button>
                  )}
                  {canEdit && release.status !== "UNDER_REVIEW" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await submitReleaseReviewAction(release.id);
                          router.refresh();
                        })
                      }
                    >
                      Submit for Review
                    </Button>
                  )}
                </div>

                {canApprove && (
                  <div className="flex items-center gap-2">
                    <Input
                      value={approvalComment}
                      onChange={(e) => setApprovalComment(e.target.value)}
                      placeholder="Review note..."
                      className="h-8 w-44 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleDecideApproval("APPROVED")}
                    >
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Collected Changes */}
        <TabsContent value="changes" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {release.changes.length} collected change(s) included in this release.
            </p>
            {canEdit && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={isPending} onClick={handleCollectChanges}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Collect GitHub &amp; Azure Changes
                </Button>
                <Button size="sm" onClick={() => setManualOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Manual Change
                </Button>
              </div>
            )}
          </div>

          {release.changes.length === 0 ? (
            <EmptySection
              icon={RefreshCw}
              title="No changes collected yet"
              description="Collect merged PRs, commits, and Azure work items or add manual entries."
            />
          ) : (
            <HairlineList>
              {release.changes.map((chg) => (
                <div
                  key={chg.id}
                  className={`flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
                    chg.isExcluded ? "opacity-50" : ""
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {chg.externalRef || chg.sourceType}
                      </Badge>
                      <span className="font-medium text-foreground">{chg.title}</span>
                    </div>
                    {chg.description && (
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">
                        {chg.description}
                      </p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Select
                        value={chg.category}
                        onValueChange={(v) =>
                          startTransition(async () => {
                            await updateChangeAction(release.id, chg.id, {
                              category: v as ReleaseChangeCategory,
                            });
                            router.refresh();
                          })
                        }
                      >
                        <SelectTrigger className="h-7 w-36 min-w-0 text-[11px] [&>span]:truncate">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() =>
                          startTransition(async () => {
                            await updateChangeAction(release.id, chg.id, {
                              isExcluded: !chg.isExcluded,
                            });
                            router.refresh();
                          })
                        }
                      >
                        {chg.isExcluded ? "Include" : "Exclude"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-destructive"
                        onClick={() =>
                          startTransition(async () => {
                            await deleteChangeAction(release.id, chg.id);
                            router.refresh();
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>

        {/* TAB 3: Publish */}
        <TabsContent value="publish" className="space-y-5">
          {canApprove && (
            <div className="space-y-4 rounded-lg border border-border bg-card p-5 text-xs">
              <h3 className="text-sm font-semibold">Publish Release Notes</h3>

              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pubChangelog}
                    onChange={(e) => setPubChangelog(e.target.checked)}
                  />
                  <span>Publish to Internal Engineering Changelog</span>
                </label>

                {release.repository && (
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pubGitHub}
                      onChange={(e) => setPubGitHub(e.target.checked)}
                    />
                    <span>
                      Publish GitHub Release ({release.repository.fullName} · tag{" "}
                      <span className="font-mono">
                        {release.targetTag || `v${release.version}`}
                      </span>
                      )
                    </span>
                  </label>
                )}
              </div>

              {projectDestinations.length > 0 && (
                <div className="space-y-2">
                  <p className="font-medium">Project Delivery Channels (Teams / Email):</p>
                  <div className="flex flex-wrap gap-2">
                    {projectDestinations.map((dest) => {
                      const active = pubDestIds.includes(dest.id);
                      return (
                        <button
                          key={dest.id}
                          type="button"
                          onClick={() =>
                            setPubDestIds((prev) =>
                              prev.includes(dest.id)
                                ? prev.filter((x) => x !== dest.id)
                                : [...prev, dest.id],
                            )
                          }
                          className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] transition-colors ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {dest.name} ({dest.channelType})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <Button size="sm" disabled={isPending || !currentNote} onClick={handlePublish}>
                  {isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Publish Now
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Publication Status
            </h4>
            {release.publications.length === 0 ? (
              <EmptySection
                icon={Send}
                title="Not published yet"
                description="Select destinations above and click Publish Now."
              />
            ) : (
              <HairlineList>
                {release.publications.map((pub) => (
                  <div
                    key={pub.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{pub.targetName}</span>
                        {pub.externalUrl && (
                          <a
                            href={pub.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {pub.errorMessage || pub.providerResponse || pub.targetType}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={pub.status === "PUBLISHED" ? "default" : "destructive"}
                        className="text-[10px]"
                      >
                        {pub.status === "PUBLISHED" && (
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                        )}
                        {pub.status}
                      </Badge>
                      {pub.status === "FAILED" && canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await retryPublicationAction(release.id, pub.id);
                              router.refresh();
                            })
                          }
                        >
                          <RotateCcw className="mr-1 h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </HairlineList>
            )}
          </div>
        </TabsContent>

        {/* TAB 4: Activity History */}
        <TabsContent value="history">
          {release.activities.length === 0 ? (
            <EmptySection
              icon={History}
              title="No activity yet"
              description="Release actions appear here."
            />
          ) : (
            <HairlineList>
              {release.activities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium">{act.summary}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {act.actor?.name ?? "System"} · {act.action}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {formatDateTime(act.createdAt)}
                  </span>
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>
      </Tabs>

      {/* Add Manual Change Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Manual Change</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddManualChange} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                value={chgTitle}
                onChange={(e) => setChgTitle(e.target.value)}
                placeholder="Updated production environment configuration"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={2}
                value={chgDesc}
                onChange={(e) => setChgDesc(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={chgCat}
                  onValueChange={(v) => setChgCat(v as ReleaseChangeCategory)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Visibility</Label>
                <Select
                  value={chgVis}
                  onValueChange={(v) => setChgVis(v as ReleaseNoteVisibility)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INTERNAL_ONLY">Internal Only</SelectItem>
                    <SelectItem value="PUBLIC">Public</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                Add Change
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
