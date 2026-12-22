"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  ExternalLink,
  History,
  Lock,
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
import {
  addManualChangeAction,
  collectChangesAction,
  decideReleaseApprovalAction,
  deleteChangeAction,
  generateReleaseNotesAction,
  publishReleaseAction,
  restoreNoteVersionAction,
  retryPublicationAction,
  rewriteNoteWithAiAction,
  submitReleaseReviewAction,
  updateChangeAction,
  updateReleaseAction,
  updateReleaseNoteAction,
} from "@/lib/actions/releases";
import type {
  DeploymentState,
  QaSignOffStatus,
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
  { value: "TECHNICAL", label: "Technical (Developers)" },
  { value: "BUSINESS", label: "Business / Stakeholders" },
  { value: "USER_FACING", label: "User-Facing / Public" },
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
  const [activeTab, setActiveTab] = useState("changes");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  // Manual change modal
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualDesc, setManualDesc] = useState("");
  const [manualCategory, setManualCategory] = useState<ReleaseChangeCategory>("IMPROVEMENTS");
  const [manualVisibility, setManualVisibility] = useState<ReleaseNoteVisibility>("PUBLIC");
  const [manualRef, setManualRef] = useState("");

  // Editor state
  const [selectedAudience, setSelectedAudience] = useState<ReleaseNoteAudience>(
    release.notes[0]?.audience ?? "INTERNAL",
  );
  const currentNote = useMemo(
    () => release.notes.find((n) => n.audience === selectedAudience) ?? null,
    [release.notes, selectedAudience],
  );
  const [editorTitle, setEditorTitle] = useState(currentNote?.title ?? "");
  const [editorSummary, setEditorSummary] = useState(currentNote?.summary ?? "");
  const [editorMarkdown, setEditorMarkdown] = useState(currentNote?.markdownContent ?? "");
  const [previewMode, setPreviewMode] = useState(false);
  const [changeSummary, setChangeSummary] = useState("");
  const currentNoteKey = `${currentNote?.id ?? "none"}:${currentNote?.versionNumber ?? 0}`;
  const [syncedNoteKey, setSyncedNoteKey] = useState(currentNoteKey);

  if (syncedNoteKey !== currentNoteKey) {
    setSyncedNoteKey(currentNoteKey);
    setEditorTitle(currentNote?.title ?? `${release.project.name} ${release.version}`);
    setEditorSummary(currentNote?.summary ?? "");
    setEditorMarkdown(currentNote?.markdownContent ?? "");
  }

  // Approval state
  const [approvalComment, setApprovalComment] = useState("");

  // Publishing state
  const [publishToChangelog, setPublishToChangelog] = useState(true);
  const [publishToGitHub, setPublishToGitHub] = useState(Boolean(release.repository));
  const [githubDraft, setGithubDraft] = useState(false);
  const [githubPrerelease, setGithubPrerelease] = useState(release.releaseType === "BETA");
  const [selectedDestIds, setSelectedDestIds] = useState<string[]>(() =>
    workspace.destinations
      .filter((d) => d.project?.id === release.project.id)
      .map((d) => d.id),
  );
  const [scheduledFor, setScheduledFor] = useState("");

  function syncEditorFromAudience(aud: ReleaseNoteAudience) {
    setSelectedAudience(aud);
    const match = release.notes.find((n) => n.audience === aud);
    setEditorTitle(match?.title ?? `${release.project.name} ${release.version}`);
    setEditorSummary(match?.summary ?? "");
    setEditorMarkdown(match?.markdownContent ?? "");
  }

  function runAction(
    fn: () => Promise<{ success: boolean; error?: string }>,
    successMsg: string,
    nextTab?: string,
  ) {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Action failed" });
        return;
      }
      setFeedback({ type: "success", message: successMsg });
      if (nextTab) setActiveTab(nextTab);
      router.refresh();
    });
  }

  function handleAddManualChange() {
    if (!manualTitle.trim()) {
      setFeedback({ type: "error", message: "Change title is required." });
      return;
    }
    startTransition(async () => {
      const res = await addManualChangeAction(release.id, {
        title: manualTitle.trim(),
        description: manualDesc.trim() || null,
        category: manualCategory,
        visibility: manualVisibility,
        externalRef: manualRef.trim() || null,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Failed to add change" });
        return;
      }
      setManualOpen(false);
      setManualTitle("");
      setManualDesc("");
      setManualRef("");
      setFeedback({ type: "success", message: "Manual change added." });
      router.refresh();
    });
  }

  function handleGenerateNotes() {
    setFeedback(null);
    startTransition(async () => {
      const res = await generateReleaseNotesAction(release.id, {
        audience: selectedAudience,
      });
      if (!res.success) {
        setFeedback({ type: "error", message: res.error ?? "Note generation failed" });
        return;
      }
      setFeedback({ type: "success", message: `Generated ${selectedAudience} release notes.` });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/releases"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Releases
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {release.project.name} · {release.version}
            </h1>
            <Badge variant="outline">{release.releaseType}</Badge>
            <Badge variant="outline">{release.environment}</Badge>
            <Badge variant="secondary">{release.status.replace(/_/g, " ")}</Badge>
            {release.isChangesLocked && (
              <Badge variant="outline" className="gap-1">
                <Lock className="h-3 w-3" />
                Snapshot Locked
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {release.name}
            {release.repository ? ` · ${release.repository.fullName}` : ""}
            {release.previousVersion ? ` · Diff from ${release.previousVersion}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="w-40">
            <Select
              value={release.deploymentStatus}
              disabled={!canEdit || isPending}
              onValueChange={(v) =>
                runAction(
                  () =>
                    updateReleaseAction(release.id, {
                      deploymentStatus: v as DeploymentState,
                    }),
                  `Deployment state set to ${v}.`,
                )
              }
            >
              <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NOT_DEPLOYED">Not Deployed</SelectItem>
                <SelectItem value="DEPLOYING">Deploying</SelectItem>
                <SelectItem value="DEPLOYED">Deployed</SelectItem>
                <SelectItem value="FAILED">Deployment Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-36">
            <Select
              value={release.qaSignOffStatus ?? "NOT_REQUESTED"}
              disabled={!canEdit || isPending}
              onValueChange={(v) =>
                runAction(
                  () =>
                    updateReleaseAction(release.id, {
                      qaSignOffStatus: v as QaSignOffStatus,
                    }),
                  `QA sign-off set to ${v}.`,
                )
              }
            >
              <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NOT_REQUESTED">QA: Not Req</SelectItem>
                <SelectItem value="PENDING">QA: Pending</SelectItem>
                <SelectItem value="PASSED">QA: Passed</SelectItem>
                <SelectItem value="FAILED">QA: Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() =>
                runAction(
                  () =>
                    collectChangesAction(release.id, {
                      includeGitHub: true,
                      includeAzure: true,
                      forceRefresh: release.isChangesLocked,
                    }),
                  "Collected latest GitHub & Azure changes.",
                )
              }
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              {release.isChangesLocked ? "Force Refresh Changes" : "Collect Changes"}
            </Button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-md border px-3.5 py-2 text-xs ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="ml-4 cursor-pointer font-medium opacity-75 hover:opacity-100"
            onClick={() => setFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Completeness Warnings */}
      {release.completenessWarnings.length > 0 && (
        <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs">
          {release.completenessWarnings.map((w, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 text-amber-700 dark:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList>
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="editor">Release Notes Editor</TabsTrigger>
          <TabsTrigger value="approvals">Approvals &amp; Activity</TabsTrigger>
          <TabsTrigger value="publish">Publishing Center</TabsTrigger>
        </TabsList>

        {/* 1. CHANGES */}
        <TabsContent value="changes" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Review collected PRs, commits, and Azure Boards work items. Adjust categories or mark
              entries Internal Only before generating notes.
            </p>
            <div className="flex items-center gap-2">
              {canEdit && (
                <Button size="sm" variant="outline" onClick={() => setManualOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Manual Change
                </Button>
              )}
              {canEdit && release.changes.length > 0 && (
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={() => {
                    handleGenerateNotes();
                    setActiveTab("editor");
                  }}
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  Generate Notes
                </Button>
              )}
            </div>
          </div>

          {release.changes.length === 0 ? (
            <EmptySection
              icon={Sparkles}
              title="No changes collected yet"
              description="Click Collect Changes to fetch GitHub PRs, commits, and Azure work items, or add a manual change."
            />
          ) : (
            <HairlineList>
              {release.changes.map((chg) => (
                <div
                  key={chg.id}
                  className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    chg.isExcluded ? "opacity-50" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {chg.sourceType.replace(/_/g, " ")}
                      </Badge>
                      {chg.externalRef &&
                        (chg.externalUrl ? (
                          <a
                            href={chg.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                          >
                            {chg.externalRef}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">
                            {chg.externalRef}
                          </span>
                        ))}
                      <span className="text-sm font-medium text-foreground">{chg.title}</span>
                    </div>
                    {chg.description && (
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {chg.description}
                      </p>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <div className="w-40">
                        <Select
                          value={chg.category}
                          disabled={isPending}
                          onValueChange={(v) =>
                            runAction(
                              () =>
                                updateChangeAction(release.id, chg.id, {
                                  category: v as ReleaseChangeCategory,
                                }),
                              "Category updated.",
                            )
                          }
                        >
                          <SelectTrigger className="h-7 w-full min-w-0 text-xs [&>span]:truncate">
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
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              updateChangeAction(release.id, chg.id, {
                                visibility:
                                  chg.visibility === "PUBLIC" ? "INTERNAL_ONLY" : "PUBLIC",
                              }),
                            "Visibility updated.",
                          )
                        }
                      >
                        {chg.visibility === "PUBLIC" ? "Public" : "Internal Only"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              updateChangeAction(release.id, chg.id, {
                                isExcluded: !chg.isExcluded,
                              }),
                            chg.isExcluded ? "Included in release." : "Excluded from release.",
                          )
                        }
                      >
                        {chg.isExcluded ? "Include" : "Exclude"}
                      </Button>
                      {chg.isManual && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-1.5 text-rose-600"
                          disabled={isPending}
                          onClick={() =>
                            runAction(
                              () => deleteChangeAction(release.id, chg.id),
                              "Manual change deleted.",
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </HairlineList>
          )}
        </TabsContent>

        {/* 2. RELEASE NOTES EDITOR */}
        <TabsContent value="editor" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-52">
                <Select
                  value={selectedAudience}
                  onValueChange={(v) => syncEditorFromAudience(v as ReleaseNoteAudience)}
                >
                  <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUDIENCE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {currentNote && (
                <Badge variant={currentNote.isApproved ? "default" : "outline"} className="text-xs">
                  v{currentNote.versionNumber} ·{" "}
                  {currentNote.isApproved ? "Approved" : "Draft / Unapproved"}
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canEdit && (
                <Button size="sm" variant="outline" disabled={isPending} onClick={handleGenerateNotes}>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  {currentNote ? "Regenerate AI Notes" : "Generate AI Notes"}
                </Button>
              )}
              {currentNote && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewMode((p) => !p)}
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                  {previewMode ? "Edit Markdown" : "Preview"}
                </Button>
              )}
            </div>
          </div>

          {!currentNote ? (
            <EmptySection
              icon={Sparkles}
              title={`No ${selectedAudience.toLowerCase()} release note generated yet`}
              description="Generate a structured draft grounded in your collected changes."
              action={
                canEdit ? (
                  <Button size="sm" disabled={isPending} onClick={handleGenerateNotes}>
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    Generate {selectedAudience} Notes
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                {canEdit && workspace.groqConfigured && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted-foreground">AI Rewrite:</span>
                    {(
                      [
                        { mode: "make_technical", label: "More Technical" },
                        { mode: "make_user_friendly", label: "User-Friendly" },
                        { mode: "shorten", label: "Shorten" },
                        { mode: "executive_summary", label: "Executive Summary" },
                      ] as const
                    ).map((btn) => (
                      <Button
                        key={btn.mode}
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              rewriteNoteWithAiAction(release.id, currentNote.id, {
                                mode: btn.mode,
                              }),
                            `Rewritten (${btn.label}).`,
                          )
                        }
                      >
                        {btn.label}
                      </Button>
                    ))}
                  </div>
                )}

                <div className="space-y-3 rounded-lg border border-border/60 bg-background p-4">
                  <Input
                    value={editorTitle}
                    onChange={(e) => setEditorTitle(e.target.value)}
                    disabled={!canEdit || previewMode}
                    placeholder="Release note title"
                    className="font-semibold"
                  />
                  <Input
                    value={editorSummary}
                    onChange={(e) => setEditorSummary(e.target.value)}
                    disabled={!canEdit || previewMode}
                    placeholder="Short release summary"
                    className="text-xs"
                  />
                  {previewMode ? (
                    <pre className="min-h-80 whitespace-pre-wrap rounded-md border border-border/60 bg-muted/20 p-4 font-sans text-xs leading-relaxed">
                      {editorMarkdown}
                    </pre>
                  ) : (
                    <Textarea
                      rows={16}
                      value={editorMarkdown}
                      onChange={(e) => setEditorMarkdown(e.target.value)}
                      disabled={!canEdit}
                      className="font-mono text-xs leading-relaxed"
                    />
                  )}
                  {canEdit && !previewMode && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <Input
                        value={changeSummary}
                        onChange={(e) => setChangeSummary(e.target.value)}
                        placeholder="Revision note (optional, e.g. Clarified breaking change)"
                        className="h-8 w-full text-xs sm:w-72"
                      />
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          runAction(
                            () =>
                              updateReleaseNoteAction(release.id, currentNote.id, {
                                title: editorTitle.trim(),
                                summary: editorSummary.trim(),
                                markdownContent: editorMarkdown,
                                changeSummary: changeSummary.trim() || null,
                              }),
                            "Saved new release note revision.",
                          )
                        }
                      >
                        <Save className="mr-1.5 h-3.5 w-3.5" />
                        Save Revision
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Version History Sidebar */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <History className="h-3.5 w-3.5" />
                  Version History
                </div>
                <HairlineList>
                  {currentNote.versions.map((ver) => (
                    <div key={ver.id} className="space-y-1 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">v{ver.versionNumber}</span>
                        {canEdit && ver.versionNumber !== currentNote.versionNumber && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[11px]"
                            disabled={isPending}
                            onClick={() =>
                              runAction(
                                () =>
                                  restoreNoteVersionAction(release.id, currentNote.id, ver.id),
                                `Restored v${ver.versionNumber}.`,
                              )
                            }
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Restore
                          </Button>
                        )}
                      </div>
                      <p className="text-muted-foreground">
                        {ver.changeSummary ?? "Saved revision"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {ver.createdBy?.name ?? "System"} · {formatDateTime(ver.createdAt)}
                      </p>
                    </div>
                  ))}
                </HairlineList>
              </div>
            </div>
          )}
        </TabsContent>

        {/* 3. APPROVALS & ACTIVITY */}
        <TabsContent value="approvals" className="space-y-6">
          <div className="rounded-lg border border-border/60 bg-background p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Review &amp; Approval</h2>
                <p className="text-xs text-muted-foreground">
                  Approving locks the current changes snapshot so late PRs cannot silently alter
                  approved notes.
                </p>
              </div>
              {canEdit && release.notes.length > 0 && release.status !== "APPROVED" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      () => submitReleaseReviewAction(release.id),
                      "Submitted release notes for review.",
                    )
                  }
                >
                  Submit for Review
                </Button>
              )}
            </div>

            {canApprove && release.notes.length > 0 && (
              <div className="space-y-3 border-t border-border/60 pt-4">
                <Textarea
                  rows={2}
                  value={approvalComment}
                  onChange={(e) => setApprovalComment(e.target.value)}
                  placeholder="Optional review comment..."
                  className="text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      runAction(
                        () =>
                          decideReleaseApprovalAction(release.id, {
                            decision: "APPROVED",
                            comment: approvalComment.trim() || null,
                            noteId: currentNote?.id ?? null,
                          }),
                        "Release notes approved.",
                      )
                    }
                  >
                    <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                    Approve Release Notes
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      runAction(
                        () =>
                          decideReleaseApprovalAction(release.id, {
                            decision: "CHANGES_REQUESTED",
                            comment: approvalComment.trim() || null,
                            noteId: currentNote?.id ?? null,
                          }),
                        "Requested changes.",
                      )
                    }
                  >
                    Request Changes
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Approval Records</h3>
              <HairlineList>
                {release.approvals.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">No approval records yet.</p>
                ) : (
                  release.approvals.map((app) => (
                    <div key={app.id} className="space-y-1 px-4 py-3 text-xs">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline">{app.decision.replace(/_/g, " ")}</Badge>
                        <span className="text-muted-foreground">Note v{app.noteVersion}</span>
                      </div>
                      {app.comment && <p className="text-foreground">{app.comment}</p>}
                      <p className="text-muted-foreground">
                        {app.reviewer?.name ?? "Pending"} · {formatDateTime(app.decidedAt ?? app.createdAt)}
                      </p>
                    </div>
                  ))
                )}
              </HairlineList>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Release Activity Timeline</h3>
              <HairlineList>
                {release.activities.map((act) => (
                  <div key={act.id} className="space-y-0.5 px-4 py-2.5 text-xs">
                    <p className="font-medium text-foreground">{act.summary}</p>
                    <p className="text-muted-foreground">
                      {act.actor?.name ?? "System"} · {formatDateTime(act.createdAt)}
                    </p>
                  </div>
                ))}
              </HairlineList>
            </div>
          </div>
        </TabsContent>

        {/* 4. PUBLISHING CENTER */}
        <TabsContent value="publish" className="space-y-6">
          <div className="rounded-lg border border-border/60 bg-background p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Publish Release Notes</h2>
              <p className="text-xs text-muted-foreground">
                Publish to GitHub Releases, the Internal Changelog, and Email/Microsoft Teams
                channels (powered by the shared Scheduler engine).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Note Variant</Label>
                <Select
                  value={selectedAudience}
                  onValueChange={(v) => setSelectedAudience(v as ReleaseNoteAudience)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUDIENCE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  Schedule Email/Teams Announcement (optional)
                </Label>
                <Input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={publishToChangelog}
                  onChange={(e) => setPublishToChangelog(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                Publish to searchable Internal Changelog
              </label>

              {release.repository && (
                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={publishToGitHub}
                      onChange={(e) => setPublishToGitHub(e.target.checked)}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    Publish GitHub Release to {release.repository.fullName}
                  </label>
                  {publishToGitHub && (
                    <div className="flex flex-wrap gap-4 pl-5 text-muted-foreground">
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={githubDraft}
                          onChange={(e) => setGithubDraft(e.target.checked)}
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        Save as GitHub Draft
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={githubPrerelease}
                          onChange={(e) => setGithubPrerelease(e.target.checked)}
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        Mark as Pre-release
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                Email &amp; Microsoft Teams Destinations
              </Label>
              <div className="flex flex-wrap gap-2">
                {workspace.destinations.map((dest) => {
                  const selected = selectedDestIds.includes(dest.id);
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() =>
                        setSelectedDestIds((prev) =>
                          prev.includes(dest.id)
                            ? prev.filter((x) => x !== dest.id)
                            : [...prev, dest.id],
                        )
                      }
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${
                        selected
                          ? "border-primary bg-primary/10 font-medium text-foreground"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      <span>{dest.name}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {dest.channelType}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>

            {canApprove && (
              <div className="flex justify-end pt-2">
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={() =>
                    runAction(
                      () =>
                        publishReleaseAction(release.id, {
                          audience: selectedAudience,
                          publishToChangelog,
                          publishToGitHub,
                          githubDraft,
                          githubPrerelease,
                          destinationIds: selectedDestIds,
                          scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
                        }),
                      "Publishing workflow executed.",
                    )
                  }
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Publish Release Notes
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Destination Publication Status</h3>
            {release.publications.length === 0 ? (
              <p className="text-xs text-muted-foreground">No publications triggered yet.</p>
            ) : (
              <HairlineList>
                {release.publications.map((pub) => (
                  <div
                    key={pub.id}
                    className="flex flex-col gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{pub.targetName}</span>
                        <Badge
                          variant="outline"
                          className={
                            pub.status === "PUBLISHED"
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : pub.status === "FAILED"
                                ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                : ""
                          }
                        >
                          {pub.status}
                        </Badge>
                        <span className="text-muted-foreground">
                          v{pub.noteVersion} · Attempt #{pub.attemptCount}
                        </span>
                      </div>
                      {pub.providerResponse && (
                        <p className="text-emerald-600 dark:text-emerald-400">
                          {pub.providerResponse}
                        </p>
                      )}
                      {pub.errorMessage && (
                        <p className="text-rose-600 dark:text-rose-400">{pub.errorMessage}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {pub.externalUrl && (
                        <Button size="sm" variant="outline" asChild>
                          <a href={pub.externalUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-1 h-3 w-3" />
                            View
                          </a>
                        </Button>
                      )}
                      {pub.status === "FAILED" && canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            runAction(
                              () => retryPublicationAction(release.id, pub.id),
                              "Retried failed publication.",
                            )
                          }
                        >
                          <RefreshCw className="mr-1 h-3 w-3" />
                          Retry
                        </Button>
                      )}
                      {pub.status === "PUBLISHED" && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                    </div>
                  </div>
                ))}
              </HairlineList>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* ADD MANUAL CHANGE MODAL */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="w-full sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Manual Change</DialogTitle>
            <DialogDescription>
              Document a feature, fix, breaking change, or known issue not captured by a PR or
              ticket.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Title</Label>
              <Input
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g., Added rate limiting on public webhook receiver"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Category</Label>
                <Select
                  value={manualCategory}
                  onValueChange={(v) => setManualCategory(v as ReleaseChangeCategory)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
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
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs text-muted-foreground">Visibility</Label>
                <Select
                  value={manualVisibility}
                  onValueChange={(v) => setManualVisibility(v as ReleaseNoteVisibility)}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PUBLIC">Public</SelectItem>
                    <SelectItem value="INTERNAL_ONLY">Internal Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Input
              value={manualRef}
              onChange={(e) => setManualRef(e.target.value)}
              placeholder="Reference ID (optional, e.g. AB#13801)"
            />
            <Textarea
              rows={3}
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
              placeholder="Details (optional)"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManualOpen(false)}>
              Cancel
            </Button>
            <Button disabled={isPending} onClick={handleAddManualChange}>
              Add Change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
