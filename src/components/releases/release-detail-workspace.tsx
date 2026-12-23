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
import { FloatingToast, type ToastMessage } from "@/components/shared/floating-toast";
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
  updateReleaseNoteAction,
} from "@/lib/actions/releases";
import type {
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
  const [feedback, setFeedback] = useState<ToastMessage | null>(null);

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

  const changelogPub = useMemo(
    () => release.publications.find((p) => p.targetType === "INTERNAL_CHANGELOG") ?? null,
    [release.publications],
  );
  const githubPub = useMemo(
    () => release.publications.find((p) => p.targetType === "GITHUB_RELEASE") ?? null,
    [release.publications],
  );
  const destPubMap = useMemo(() => {
    const map = new Map<string, ReleaseDetailRecord["publications"][number]>();
    for (const p of release.publications) {
      if (p.destination?.id && !map.has(p.destination.id)) {
        map.set(p.destination.id, p);
      }
    }
    return map;
  }, [release.publications]);

  // Publish state — only default-check unpublished targets
  const [pubChangelog, setPubChangelog] = useState(
    !release.publications.some(
      (p) => p.targetType === "INTERNAL_CHANGELOG" && p.status === "PUBLISHED",
    ),
  );
  const [pubGitHub, setPubGitHub] = useState(
    Boolean(release.repository) &&
      !release.publications.some(
        (p) => p.targetType === "GITHUB_RELEASE" && p.status === "PUBLISHED",
      ),
  );
  const [pubDestIds, setPubDestIds] = useState<string[]>([]);
  const [approvalComment, setApprovalComment] = useState("");

  const projectDestinations = useMemo(
    () =>
      workspace.destinations.filter(
        (d) => d.project?.id === release.project.id || d.channelType === "MICROSOFT_TEAMS",
      ),
    [workspace.destinations, release.project.id],
  );
  const teamsDestinations = useMemo(
    () => projectDestinations.filter((d) => d.channelType === "MICROSOFT_TEAMS"),
    [projectDestinations],
  );
  const emailDestinations = useMemo(
    () => projectDestinations.filter((d) => d.channelType === "EMAIL"),
    [projectDestinations],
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

  function handlePublish(forceTarget?: {
    changelog?: boolean;
    github?: boolean;
    destinationId?: string;
  }) {
    setFeedback(null);
    startTransition(async () => {
      const res = await publishReleaseAction(release.id, {
        audience: currentNote?.audience ?? selectedAudience,
        publishToChangelog: forceTarget ? Boolean(forceTarget.changelog) : pubChangelog,
        publishToGitHub: forceTarget ? Boolean(forceTarget.github) : pubGitHub,
        destinationIds: forceTarget
          ? forceTarget.destinationId
            ? [forceTarget.destinationId]
            : []
          : pubDestIds,
        forceRepublish: Boolean(forceTarget),
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Publishing failed." });
        return;
      }
      if (!forceTarget) {
        setPubDestIds([]);
        setPubChangelog(false);
        setPubGitHub(false);
      }
      setFeedback({
        type: "success",
        message: forceTarget
          ? "Re-published release notes."
          : "Published to selected destinations.",
      });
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
      <FloatingToast toast={feedback} onDismiss={() => setFeedback(null)} />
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
      </div>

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
        <TabsContent value="publish" className="space-y-6">
          {/* Signal Summary Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Microsoft Teams",
                doneCount: teamsDestinations.filter(
                  (d) => destPubMap.get(d.id)?.status === "PUBLISHED",
                ).length,
                totalCount: teamsDestinations.length,
                emptyText: "No channels linked",
              },
              {
                label: "GitHub Releases",
                doneCount: githubPub?.status === "PUBLISHED" ? 1 : 0,
                totalCount: release.repository ? 1 : 0,
                failed: githubPub?.status === "FAILED",
                emptyText: "No repo linked",
              },
              {
                label: "Email Lists",
                doneCount: emailDestinations.filter(
                  (d) => destPubMap.get(d.id)?.status === "PUBLISHED",
                ).length,
                totalCount: emailDestinations.length,
                emptyText: "No email lists",
              },
              {
                label: "Changelog",
                doneCount: changelogPub?.status === "PUBLISHED" ? 1 : 0,
                totalCount: 1,
                emptyText: "Not published",
              },
            ].map((sig) => (
              <div
                key={sig.label}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-xs"
              >
                <span className="font-medium text-muted-foreground">{sig.label}</span>
                {sig.totalCount === 0 ? (
                  <span className="text-[11px] text-muted-foreground">{sig.emptyText}</span>
                ) : sig.failed ? (
                  <Badge variant="destructive" className="text-[10px]">
                    Failed
                  </Badge>
                ) : sig.doneCount > 0 ? (
                  <Badge
                    variant="outline"
                    className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                  >
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    {sig.totalCount > 1 ? `${sig.doneCount}/${sig.totalCount} Sent` : "Published"}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    Not Sent
                  </Badge>
                )}
              </div>
            ))}
          </div>

          {!currentNote ? (
            <EmptySection
              icon={Sparkles}
              title="Generate release notes first"
              description="Generate or write release notes in the Release Notes tab before publishing."
              action={
                <Button size="sm" onClick={() => setActiveTab("notes")}>
                  Go to Release Notes
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              {/* 1. Microsoft Teams Channels */}
              <div className="space-y-3 rounded-lg border border-border bg-card p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Microsoft Teams Channels</h3>
                    <p className="text-muted-foreground">
                      Post formatted Adaptive Card release notes directly to Teams.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={`/projects/${release.project.id}?tab=channels`}>
                      Manage Channels
                    </Link>
                  </Button>
                </div>

                {teamsDestinations.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border px-3 py-3 text-muted-foreground">
                    No Microsoft Teams channels connected yet. Add one in{" "}
                    <Link
                      href={`/projects/${release.project.id}?tab=channels`}
                      className="font-medium text-primary hover:underline"
                    >
                      {release.project.name} &rarr; Channels &amp; Emails
                    </Link>
                    .
                  </p>
                ) : (
                  <HairlineList>
                    {teamsDestinations.map((dest) => {
                      const pub = destPubMap.get(dest.id);
                      const isDone = pub?.status === "PUBLISHED";
                      const isFailed = pub?.status === "FAILED";
                      const checked = pubDestIds.includes(dest.id);

                      return (
                        <div
                          key={dest.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <label
                            className={`flex items-center gap-2.5 ${
                              isDone ? "cursor-default" : "cursor-pointer"
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={isDone || !canEdit}
                              checked={isDone ? true : checked}
                              onChange={() =>
                                setPubDestIds((prev) =>
                                  checked
                                    ? prev.filter((x) => x !== dest.id)
                                    : [...prev, dest.id],
                                )
                              }
                            />
                            <div>
                              <span className="font-medium text-foreground">{dest.name}</span>
                              {dest.project && (
                                <span className="ml-2 text-[11px] text-muted-foreground">
                                  ({dest.project.code})
                                </span>
                              )}
                              {isFailed && pub?.errorMessage && (
                                <p className="text-[11px] text-destructive">{pub.errorMessage}</p>
                              )}
                            </div>
                          </label>

                          <div className="flex items-center gap-2">
                            {isDone ? (
                              <>
                                <Badge
                                  variant="outline"
                                  className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                                >
                                  <CheckCircle2 className="mr-1 h-3 w-3" />
                                  Sent {pub?.publishedAt ? `· ${formatDateTime(pub.publishedAt)}` : ""}
                                </Badge>
                                {canEdit && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2.5 text-[11px]"
                                    disabled={isPending}
                                    onClick={() => handlePublish({ destinationId: dest.id })}
                                  >
                                    Re-send
                                  </Button>
                                )}
                              </>
                            ) : isFailed ? (
                              <>
                                <Badge variant="destructive" className="text-[10px]">
                                  Failed
                                </Badge>
                                {canEdit && pub && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2.5 text-[11px]"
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
                              </>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                Ready
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </HairlineList>
                )}
              </div>

              {/* 2. Email Lists, GitHub Releases & Changelog */}
              <div className="space-y-3 rounded-lg border border-border bg-card p-5 text-xs">
                <h3 className="text-sm font-semibold">GitHub Releases, Email &amp; Changelog</h3>

                <HairlineList>
                  {/* GitHub Release Row */}
                  {release.repository && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <label
                        className={`flex items-center gap-2.5 ${
                          githubPub?.status === "PUBLISHED" ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={githubPub?.status === "PUBLISHED" || !canEdit}
                          checked={githubPub?.status === "PUBLISHED" ? true : pubGitHub}
                          onChange={(e) => setPubGitHub(e.target.checked)}
                        />
                        <div>
                          <span className="font-medium text-foreground">
                            GitHub Releases ({release.repository.fullName})
                          </span>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Tag: {release.targetTag || `v${release.version}`}
                          </p>
                          {githubPub?.status === "FAILED" && githubPub.errorMessage && (
                            <p className="text-[11px] text-destructive">{githubPub.errorMessage}</p>
                          )}
                        </div>
                      </label>
                      <div className="flex items-center gap-2">
                        {githubPub?.status === "PUBLISHED" ? (
                          <>
                            {githubPub.externalUrl && (
                              <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" asChild>
                                <a href={githubPub.externalUrl} target="_blank" rel="noreferrer">
                                  View Release <ExternalLink className="ml-1 h-3 w-3" />
                                </a>
                              </Button>
                            )}
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Published
                            </Badge>
                            {canEdit && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px]"
                                disabled={isPending}
                                onClick={() => handlePublish({ github: true })}
                              >
                                Update
                              </Button>
                            )}
                          </>
                        ) : githubPub?.status === "FAILED" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                await retryPublicationAction(release.id, githubPub.id);
                                router.refresh();
                              })
                            }
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Retry
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Not Published
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Project Email Lists */}
                  {emailDestinations.map((dest) => {
                    const pub = destPubMap.get(dest.id);
                    const isDone = pub?.status === "PUBLISHED";
                    const isFailed = pub?.status === "FAILED";
                    const checked = pubDestIds.includes(dest.id);

                    return (
                      <div
                        key={dest.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <label
                          className={`flex items-center gap-2.5 ${
                            isDone ? "cursor-default" : "cursor-pointer"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={isDone || !canEdit}
                            checked={isDone ? true : checked}
                            onChange={() =>
                              setPubDestIds((prev) =>
                                checked ? prev.filter((x) => x !== dest.id) : [...prev, dest.id],
                              )
                            }
                          />
                          <div>
                            <span className="font-medium text-foreground">Email: {dest.name}</span>
                            {isFailed && pub?.errorMessage && (
                              <p className="text-[11px] text-destructive">{pub.errorMessage}</p>
                            )}
                          </div>
                        </label>
                        <div className="flex items-center gap-2">
                          {isDone ? (
                            <>
                              <Badge
                                variant="outline"
                                className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                              >
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                Sent
                              </Badge>
                              {canEdit && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-[11px]"
                                  disabled={isPending}
                                  onClick={() => handlePublish({ destinationId: dest.id })}
                                >
                                  Re-send
                                </Button>
                              )}
                            </>
                          ) : isFailed && pub ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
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
                          ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                              Not Sent
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Internal Changelog Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <label
                      className={`flex items-center gap-2.5 ${
                        changelogPub?.status === "PUBLISHED" ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={changelogPub?.status === "PUBLISHED" || !canEdit}
                        checked={changelogPub?.status === "PUBLISHED" ? true : pubChangelog}
                        onChange={(e) => setPubChangelog(e.target.checked)}
                      />
                      <span className="font-medium text-foreground">
                        Internal Engineering Changelog
                      </span>
                    </label>
                    {changelogPub?.status === "PUBLISHED" ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Published
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Not Published
                      </Badge>
                    )}
                  </div>
                </HairlineList>

                {canEdit && (
                  <div className="flex items-center justify-end pt-2">
                    <Button
                      size="sm"
                      disabled={
                        isPending ||
                        (!pubChangelog && !pubGitHub && pubDestIds.length === 0)
                      }
                      onClick={() => handlePublish()}
                    >
                      {isPending ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Publish Selected
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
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
