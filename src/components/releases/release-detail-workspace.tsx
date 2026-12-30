"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  GitBranch,
  GitPullRequest,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  collectChangesAction,
  collectPrsIntoReleaseAction,
  deleteChangeAction,
  fetchLatestMergedPrAction,
  fetchRepoRefsAction,
  generateReleaseNotesAction,
  publishReleaseAction,
  retryPublicationAction,
  updateChangeAction,
  updateReleaseNoteAction,
} from "@/lib/actions/releases";
import type {
  LatestMergedPrResponse,
  ReleaseChangeCategory,
  ReleaseDetailRecord,
  ReleaseNoteAudience,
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
}: {
  release: ReleaseDetailRecord;
  workspace: ReleasesWorkspaceData;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState("changes");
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

  const noteSig = `${currentNote?.id ?? "none"}:${currentNote?.versionNumber ?? 0}:${currentNote?.title ?? ""}:${currentNote?.summary ?? ""}:${currentNote?.markdownContent ?? ""}`;
  const [syncedNoteSig, setSyncedNoteSig] = useState(noteSig);
  const [noteTitle, setNoteTitle] = useState(currentNote?.title ?? "");
  const [noteSummary, setNoteSummary] = useState(currentNote?.summary ?? "");
  const [noteMarkdown, setNoteMarkdown] = useState(currentNote?.markdownContent ?? "");
  const [savedSnapshot, setSavedSnapshot] = useState({
    noteId: currentNote?.id ?? "",
    title: currentNote?.title ?? "",
    summary: currentNote?.summary ?? "",
    markdown: currentNote?.markdownContent ?? "",
  });
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [customInstructions, setCustomInstructions] = useState("");

  if (noteSig !== syncedNoteSig) {
    setSyncedNoteSig(noteSig);
    setNoteTitle(currentNote?.title ?? "");
    setNoteSummary(currentNote?.summary ?? "");
    setNoteMarkdown(currentNote?.markdownContent ?? "");
    setSavedSnapshot({
      noteId: currentNote?.id ?? "",
      title: currentNote?.title ?? "",
      summary: currentNote?.summary ?? "",
      markdown: currentNote?.markdownContent ?? "",
    });
  }

  const hasUnsavedNoteChanges = Boolean(
    currentNote &&
      (savedSnapshot.noteId !== currentNote.id ||
        noteTitle !== savedSnapshot.title ||
        noteSummary !== savedSnapshot.summary ||
        noteMarkdown !== savedSnapshot.markdown),
  );

  // Add PRs / Commits modal
  const [addPrOpen, setAddPrOpen] = useState(false);
  const [prLookupBranch, setPrLookupBranch] = useState(
    release.sourceBranch || release.repository?.defaultBranch || "",
  );
  const [branchOptions, setBranchOptions] = useState<string[]>([]);
  const [fetchedPrs, setFetchedPrs] = useState<LatestMergedPrResponse | null>(null);
  const [loadingMorePrs, setLoadingMorePrs] = useState(false);
  const [pickedPrNumbers, setPickedPrNumbers] = useState<number[]>([]);
  const [pickedCommitShas, setPickedCommitShas] = useState<string[]>([]);

  // Order changes newest to oldest cleanly
  const orderedChanges = useMemo(() => {
    return [...release.changes].sort((a, b) => {
      const timeDiff =
        (b.createdAt ? new Date(b.createdAt).getTime() : 0) -
        (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      if (timeDiff !== 0) return timeDiff;
      return (b.prNumber ?? 0) - (a.prNumber ?? 0);
    });
  }, [release.changes]);

  const includedCount = useMemo(
    () => release.changes.filter((c) => !c.isExcluded).length,
    [release.changes],
  );
  const excludedCount = release.changes.length - includedCount;

  const existingPrNumbers = useMemo(
    () => new Set(release.changes.map((c) => c.prNumber).filter((n): n is number => n !== null)),
    [release.changes],
  );
  const existingCommitShas = useMemo(
    () => new Set(release.changes.map((c) => c.commitSha).filter((s): s is string => Boolean(s))),
    [release.changes],
  );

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

  const projectDestinations = useMemo(
    () => workspace.destinations.filter((d) => d.project?.id === release.project.id),
    [workspace.destinations, release.project.id],
  );

  const selectedPublishCount =
    (pubChangelog && changelogPub?.status !== "PUBLISHED" ? 1 : 0) +
    (release.repository && pubGitHub && githubPub?.status !== "PUBLISHED" ? 1 : 0) +
    pubDestIds.length;

  function syncNoteFields(note: ReleaseDetailRecord["notes"][number] | null) {
    setNoteTitle(note?.title ?? "");
    setNoteSummary(note?.summary ?? "");
    setNoteMarkdown(note?.markdownContent ?? "");
    setSavedSnapshot({
      noteId: note?.id ?? "",
      title: note?.title ?? "",
      summary: note?.summary ?? "",
      markdown: note?.markdownContent ?? "",
    });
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
    });
  }

  function handleOpenAddPrModal() {
    setAddPrOpen(true);
    setFetchedPrs(null);
    setPickedPrNumbers([]);
    setPickedCommitShas([]);
    if (release.repository) {
      startTransition(async () => {
        const refs = await fetchRepoRefsAction(release.repository!.id);
        if (refs.success && refs.data) {
          setBranchOptions(refs.data.branches);
        }
        const prRes = await fetchLatestMergedPrAction(
          release.repository!.id,
          prLookupBranch || release.repository!.defaultBranch,
        );
        if (prRes.success && prRes.data) {
          setFetchedPrs(prRes.data);
          setPrLookupBranch(prRes.data.selectedBranch);
        }
      });
    }
  }

  function handleLoadPrsForBranch() {
    if (!release.repository) return;
    startTransition(async () => {
      const res = await fetchLatestMergedPrAction(
        release.repository!.id,
        prLookupBranch || undefined,
      );
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to load PRs for branch." });
        return;
      }
      setFetchedPrs(res.data);
      setPrLookupBranch(res.data.selectedBranch);
      setPickedPrNumbers([]);
      setPickedCommitShas([]);
    });
  }

  async function handleLoadMoreModalPrs() {
    if (!release.repository || !fetchedPrs) return;
    const nextPage = (fetchedPrs.page ?? 1) + 1;
    setLoadingMorePrs(true);
    try {
      const res = await fetchLatestMergedPrAction(
        release.repository.id,
        fetchedPrs.selectedBranch,
        undefined,
        nextPage,
      );
      if (!res.success || !res.data) {
        setFeedback({ type: "error", message: res.error ?? "Failed to load earlier PRs." });
        return;
      }
      const nextData = res.data;
      setFetchedPrs((prev) => {
        if (!prev) return nextData;
        const seenNums = new Set(prev.recentMergedPrs.map((p) => p.number));
        const seenShas = new Set(prev.recentCommits.map((c) => c.sha));
        return {
          ...prev,
          page: nextPage,
          hasMorePrs: nextData.hasMorePrs,
          hasMoreCommits: nextData.hasMoreCommits,
          recentMergedPrs: [
            ...prev.recentMergedPrs,
            ...nextData.recentMergedPrs.filter((p) => !seenNums.has(p.number)),
          ],
          recentCommits: [
            ...prev.recentCommits,
            ...nextData.recentCommits.filter((c) => !seenShas.has(c.sha)),
          ],
        };
      });
    } finally {
      setLoadingMorePrs(false);
    }
  }

  function handleAddPickedPrs() {
    if (pickedPrNumbers.length === 0 && pickedCommitShas.length === 0) return;
    startTransition(async () => {
      const res = await collectPrsIntoReleaseAction(release.id, {
        branch: prLookupBranch || undefined,
        prNumbers: pickedPrNumbers,
        commitShas: pickedCommitShas,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to add selected PRs." });
        return;
      }
      setAddPrOpen(false);
      setFeedback({
        type: "success",
        message: `Added ${res.data?.addedCount ?? 0} change(s) to this release.`,
      });
    });
  }

  function handleGenerateNotes(switchToNotesTab = false) {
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
      const nextNote =
        res.data?.notes?.find((n) => n.audience === selectedAudience) ??
        res.data?.notes?.[0] ??
        null;
      if (nextNote) {
        syncNoteFields(nextNote);
      }
      router.refresh();
      setFeedback({ type: "success", message: "Release notes generated." });
      if (switchToNotesTab) {
        setActiveTab("notes");
      }
    });
  }

  function handleSaveNote() {
    if (!currentNote || !noteMarkdown.trim() || !hasUnsavedNoteChanges) return;
    setFeedback(null);
    setIsSavingNote(true);
    const nextTitle = noteTitle.trim() || currentNote.title;
    const nextSummary = noteSummary.trim();
    startTransition(async () => {
      try {
        const res = await updateReleaseNoteAction(release.id, currentNote.id, {
          title: nextTitle,
          summary: nextSummary,
          markdownContent: noteMarkdown,
        });
        if (!res.success) {
          setFeedback({ type: "error", message: res.error ?? "Failed to save note." });
          return;
        }
        setNoteTitle(nextTitle);
        setNoteSummary(nextSummary);
        setSavedSnapshot({
          noteId: currentNote.id,
          title: nextTitle,
          summary: nextSummary,
          markdown: noteMarkdown,
        });
        router.refresh();
        setFeedback({ type: "success", message: "Saved release notes." });
      } finally {
        setIsSavingNote(false);
      }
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
          {release.sourceBranch && (
            <span className="font-mono">branch: {release.sourceBranch}</span>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="notes">Release Notes</TabsTrigger>
          <TabsTrigger value="publish">Publish</TabsTrigger>
        </TabsList>

        {/* TAB 1: Changes First (Newest -> Oldest, Crisp Include/Exclude, Add PRs) */}
        <TabsContent value="changes" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{includedCount} included</span>
              {excludedCount > 0 && <span>· {excludedCount} excluded</span>}
              <span>· newest first</span>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                {release.repository && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleOpenAddPrModal}
                  >
                    <GitPullRequest className="mr-1.5 h-3.5 w-3.5" />
                    Add PRs
                  </Button>
                )}
                <Button size="sm" variant="outline" disabled={isPending} onClick={handleCollectChanges}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Sync Branch
                </Button>
                <Button
                  size="sm"
                  disabled={isPending || includedCount === 0}
                  onClick={() => handleGenerateNotes(true)}
                >
                  {isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Generate Release Notes
                </Button>
              </div>
            )}
          </div>

          {orderedChanges.length === 0 ? (
            <EmptySection
              icon={GitPullRequest}
              title="No changes collected yet"
              description="Add merged PRs or sync your branch to populate changes for this release."
              action={
                canEdit && release.repository ? (
                  <Button size="sm" onClick={handleOpenAddPrModal}>
                    <GitPullRequest className="mr-1.5 h-3.5 w-3.5" />
                    Add PRs
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <HairlineList>
              {orderedChanges.map((chg) => (
                <div
                  key={chg.id}
                  className={`flex flex-col gap-3 px-4 py-3 text-xs transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    chg.isExcluded ? "bg-muted/25" : "hover:bg-muted/20"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {chg.externalRef || chg.sourceType}
                      </Badge>
                      <span
                        className={`font-medium ${
                          chg.isExcluded
                            ? "text-muted-foreground line-through"
                            : "text-foreground"
                        }`}
                      >
                        {chg.title}
                      </span>
                      {chg.isExcluded && (
                        <Badge variant="secondary" className="text-[10px] text-muted-foreground">
                          Excluded
                        </Badge>
                      )}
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
                        type="button"
                        size="sm"
                        variant={chg.isExcluded ? "outline" : "secondary"}
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await updateChangeAction(release.id, chg.id, {
                              isExcluded: !chg.isExcluded,
                            });
                          })
                        }
                        className={`h-7 cursor-pointer px-2.5 text-[11px] ${
                          chg.isExcluded
                            ? "border-brand/40 text-brand-text hover:bg-brand-subtle"
                            : "border-status-success/30 bg-status-success/10 text-status-success hover:bg-status-success/20"
                        }`}
                      >
                        {chg.isExcluded ? (
                          <>
                            <Plus className="mr-1 h-3 w-3" />
                            Include
                          </>
                        ) : (
                          <>
                            <Check className="mr-1 h-3 w-3" />
                            Included
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        className="h-7 w-7 p-0 text-destructive"
                        onClick={() =>
                          startTransition(async () => {
                            await deleteChangeAction(release.id, chg.id);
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

        {/* TAB 2: Release Notes Editor & AI Generator (No review workflow clutter) */}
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
              <Button size="sm" disabled={isPending} onClick={() => handleGenerateNotes(false)}>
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
              description="Include the changes you want in the Changes tab, then click Generate Release Notes."
              action={
                canEdit ? (
                  <Button size="sm" disabled={isPending} onClick={() => handleGenerateNotes(false)}>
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
                <Label className="text-xs">
                  Markdown Release Notes (v{currentNote.versionNumber})
                </Label>
                <Textarea
                  rows={16}
                  value={noteMarkdown}
                  onChange={(e) => setNoteMarkdown(e.target.value)}
                  className="font-mono text-xs"
                  disabled={!canEdit}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {canEdit && (
                  <Button
                    size="sm"
                    variant={hasUnsavedNoteChanges ? "default" : "outline"}
                    disabled={isPending || !hasUnsavedNoteChanges || !noteMarkdown.trim()}
                    onClick={handleSaveNote}
                  >
                    {isSavingNote ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : hasUnsavedNoteChanges ? (
                      <>
                        <Save className="mr-1.5 h-3.5 w-3.5" />
                        Save Changes
                      </>
                    ) : (
                      <>
                        <Check className="mr-1.5 h-3.5 w-3.5 text-status-success" />
                        Saved
                      </>
                    )}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setActiveTab("publish")}>
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Continue to Publish
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Clean Publish Workspace (Top Publish Bar + Interactive Targets) */}
        <TabsContent value="publish" className="space-y-5">
          {!currentNote ? (
            <EmptySection
              icon={Sparkles}
              title="Generate release notes first"
              description="Generate release notes from your selected PRs before publishing."
              action={
                <Button size="sm" onClick={() => setActiveTab("notes")}>
                  Go to Release Notes
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              {/* Top Publish Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-foreground">
                    Publish: {currentNote.title}
                  </p>
                  <p className="text-muted-foreground">
                    {selectedPublishCount} destination{selectedPublishCount === 1 ? "" : "s"} selected
                  </p>
                </div>

                {canEdit && (
                  <Button
                    size="sm"
                    disabled={isPending || selectedPublishCount === 0}
                    onClick={() => handlePublish()}
                  >
                    {isPending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Publish Selected ({selectedPublishCount})
                  </Button>
                )}
              </div>

              {/* Section 1: Repository & Changelog */}
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="border-b border-border/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  GitHub &amp; Changelog
                </div>
                <div className="divide-y divide-border/60 text-xs">
                  {release.repository && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        disabled={githubPub?.status === "PUBLISHED" || !canEdit}
                        onClick={() => setPubGitHub((v) => !v)}
                        className={`flex items-center gap-3 text-left ${
                          githubPub?.status === "PUBLISHED" ? "cursor-default" : "cursor-pointer"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            githubPub?.status === "PUBLISHED" || pubGitHub
                              ? "border-brand bg-brand text-brand-foreground"
                              : "border-border bg-background"
                          }`}
                        >
                          {(githubPub?.status === "PUBLISHED" || pubGitHub) && (
                            <Check className="h-3 w-3" />
                          )}
                        </span>
                        <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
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
                      </button>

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
                              className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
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
                              })
                            }
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Retry
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Ready
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      disabled={changelogPub?.status === "PUBLISHED" || !canEdit}
                      onClick={() => setPubChangelog((v) => !v)}
                      className={`flex items-center gap-3 text-left ${
                        changelogPub?.status === "PUBLISHED" ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          changelogPub?.status === "PUBLISHED" || pubChangelog
                            ? "border-brand bg-brand text-brand-foreground"
                            : "border-border bg-background"
                        }`}
                      >
                        {(changelogPub?.status === "PUBLISHED" || pubChangelog) && (
                          <Check className="h-3 w-3" />
                        )}
                      </span>
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-medium text-foreground">
                        Internal Engineering Changelog
                      </span>
                    </button>

                    {changelogPub?.status === "PUBLISHED" ? (
                      <Badge
                        variant="outline"
                        className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
                      >
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Published
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Ready
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2: Project Teams Channels & Email Recipients */}
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Teams Channels &amp; Email Recipients
                  </span>
                  <Link
                    href={`/projects/${release.project.id}?tab=channels`}
                    className="text-xs font-medium text-brand-text hover:underline"
                  >
                    Manage Channels &amp; Emails →
                  </Link>
                </div>

                {projectDestinations.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-muted-foreground">
                    No Teams channels or Email lists linked to {release.project.name} yet.{" "}
                    <Link
                      href={`/projects/${release.project.id}?tab=channels`}
                      className="font-medium text-brand-text hover:underline"
                    >
                      Add channels or emails
                    </Link>
                    .
                  </p>
                ) : (
                  <div className="divide-y divide-border/60 text-xs">
                    {projectDestinations.map((dest) => {
                      const pub = destPubMap.get(dest.id);
                      const isDone = pub?.status === "PUBLISHED";
                      const isFailed = pub?.status === "FAILED";
                      const checked = pubDestIds.includes(dest.id);

                      return (
                        <div
                          key={dest.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <button
                            type="button"
                            disabled={isDone || !canEdit}
                            onClick={() =>
                              setPubDestIds((prev) =>
                                checked
                                  ? prev.filter((x) => x !== dest.id)
                                  : [...prev, dest.id],
                              )
                            }
                            className={`flex items-center gap-3 text-left ${
                              isDone ? "cursor-default" : "cursor-pointer"
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                isDone || checked
                                  ? "border-brand bg-brand text-brand-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              {(isDone || checked) && <Check className="h-3 w-3" />}
                            </span>
                            {dest.channelType === "EMAIL" ? (
                              <Mail className="h-3.5 w-3.5 text-status-info" />
                            ) : (
                              <MessageSquare className="h-3.5 w-3.5 text-brand-text" />
                            )}
                            <div>
                              <span className="font-medium text-foreground">{dest.name}</span>
                              <span className="ml-2 text-[11px] text-muted-foreground">
                                {dest.channelType === "EMAIL" ? "Email" : "Microsoft Teams"}
                              </span>
                              {isFailed && pub?.errorMessage && (
                                <p className="text-[11px] text-destructive">{pub.errorMessage}</p>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-2">
                            {isDone ? (
                              <>
                                <Badge
                                  variant="outline"
                                  className="border-status-success/30 bg-status-success/10 text-[10px] text-status-success"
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
                  </div>
                )}
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Add PRs / Past Changes Modal */}
      <Dialog open={addPrOpen} onOpenChange={setAddPrOpen}>
        <DialogContent className="max-h-[90vh] w-full overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add Past PRs &amp; Commits</DialogTitle>
            <DialogDescription>
              Pick a branch and select merged PRs or commits to add into this release.
            </DialogDescription>
          </DialogHeader>

          <div className="min-w-0 space-y-4">
            <div className="flex min-w-0 flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs text-muted-foreground">Branch</Label>
                <Select value={prLookupBranch} onValueChange={setPrLookupBranch}>
                  <SelectTrigger className="h-9 w-full min-w-0 font-mono text-xs [&>span]:truncate">
                    <SelectValue placeholder="Choose branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {(branchOptions.length > 0 ? branchOptions : [prLookupBranch]).map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={handleLoadPrsForBranch}
              >
                {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Load PRs
              </Button>
            </div>

            {fetchedPrs && (
              <div className="space-y-3">
                {fetchedPrs.recentMergedPrs.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-foreground">
                      Merged PRs targeting {fetchedPrs.selectedBranch}
                    </p>
                    <div className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border bg-card">
                      {fetchedPrs.recentMergedPrs.map((pr) => {
                        const alreadyIn = existingPrNumbers.has(pr.number);
                        const checked = pickedPrNumbers.includes(pr.number);
                        return (
                          <button
                            key={pr.number}
                            type="button"
                            disabled={alreadyIn}
                            onClick={() =>
                              setPickedPrNumbers((prev) =>
                                checked
                                  ? prev.filter((n) => n !== pr.number)
                                  : [...prev, pr.number],
                              )
                            }
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs ${
                              alreadyIn
                                ? "cursor-default bg-muted/30 text-muted-foreground"
                                : "cursor-pointer hover:bg-muted/30"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  alreadyIn || checked
                                    ? "border-brand bg-brand text-brand-foreground"
                                    : "border-border bg-background"
                                }`}
                              >
                                {(alreadyIn || checked) && <Check className="h-3 w-3" />}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                #{pr.number}
                              </span>
                              <span className="truncate font-medium">{pr.title}</span>
                            </div>
                            {alreadyIn ? (
                              <Badge variant="outline" className="text-[10px]">
                                Already added
                              </Badge>
                            ) : (
                              <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                                @{pr.author}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {fetchedPrs.hasMorePrs && (
                      <div className="flex justify-center pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingMorePrs}
                          onClick={() => void handleLoadMoreModalPrs()}
                          className="h-7 text-[11px]"
                        >
                          {loadingMorePrs && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                          Load earlier PRs
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {fetchedPrs.recentCommits.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-foreground">
                      Recent Direct Commits on {fetchedPrs.selectedBranch}
                    </p>
                    <div className="max-h-40 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border bg-card">
                      {fetchedPrs.recentCommits.map((c) => {
                        const alreadyIn = existingCommitShas.has(c.sha);
                        const checked = pickedCommitShas.includes(c.sha);
                        return (
                          <button
                            key={c.sha}
                            type="button"
                            disabled={alreadyIn}
                            onClick={() =>
                              setPickedCommitShas((prev) =>
                                checked
                                  ? prev.filter((s) => s !== c.sha)
                                  : [...prev, c.sha],
                              )
                            }
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs ${
                              alreadyIn
                                ? "cursor-default bg-muted/30 text-muted-foreground"
                                : "cursor-pointer hover:bg-muted/30"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  alreadyIn || checked
                                    ? "border-brand bg-brand text-brand-foreground"
                                    : "border-border bg-background"
                                }`}
                              >
                                {(alreadyIn || checked) && <Check className="h-3 w-3" />}
                              </span>
                              <span className="truncate font-medium">{c.message}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                              {alreadyIn ? "Added" : c.shortSha}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {fetchedPrs.hasMorePrs && (
                      <div className="flex justify-center pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingMorePrs}
                          onClick={() => void handleLoadMoreModalPrs()}
                          className="h-7 text-[11px]"
                        >
                          {loadingMorePrs && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                          Load earlier PRs
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddPrOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending || (pickedPrNumbers.length === 0 && pickedCommitShas.length === 0)}
              onClick={handleAddPickedPrs}
            >
              {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Add Selected ({pickedPrNumbers.length + pickedCommitShas.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
