"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Code2,
  Copy,
  Eye,
  GitBranch,
  GitPullRequest,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { HairlineList } from "@/components/shared/hairline-list";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { MarkdownEditor } from "@/components/documentation/markdown-editor";
import { DocVersionHistoryPanel } from "@/components/documentation/doc-version-history";
import { useToast } from "@/components/shared/floating-toast";
import {
  createDocumentAction,
  deleteDocumentAction,
  updateDocumentAction,
} from "@/lib/actions/documentation";
import { proposeRepoDocPrAction } from "@/lib/actions/operations";
import { formatShortDate } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { DocumentCategory } from "@/lib/domain-types";

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  PRODUCT_OVERVIEW: "Product Overview",
  PLATFORM_ARCHITECTURE: "Architecture",
  TECHNOLOGY_STACK: "Tech Stack",
  DATABASE_DESIGN: "Database Design",
  API_DOCUMENTATION: "API Docs",
  MODULE_SPECIFICATIONS: "Module Specs",
  INTEGRATION_DOCUMENTATION: "Integrations",
  SECURITY_ARCHITECTURE: "Security",
  DEVELOPMENT_GUIDELINES: "Guidelines",
  DEPLOYMENT_DOCUMENTATION: "Deployment",
};

export interface DocumentListItem {
  id: string;
  title: string;
  slug: string;
  category: DocumentCategory;
  content: string;
  version: number;
  updatedAt: Date | string;
  projectId: string | null;
  repositoryId?: string | null;
  filePath?: string | null;
  branch?: string | null;
  project: { id: string; code: string; name: string } | null;
  author: { id: string; name: string } | null;
  repository?: { id: string; fullName: string; defaultBranch: string } | null;
  _count?: { revisions: number };
}

interface DocumentationWorkspaceProps {
  documents: DocumentListItem[];
  projects: { id: string; code: string; name: string }[];
  repositories?: { id: string; fullName: string; defaultBranch: string }[];
  canEdit: boolean;
  projectScopeId?: string;
}

export function DocumentationWorkspace({
  documents,
  projects,
  repositories = [],
  canEdit,
  projectScopeId,
}: DocumentationWorkspaceProps) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string>(documents[0]?.id ?? "");
  const [readerViewMode, setReaderViewMode] = useState<"preview" | "raw">("preview");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Full-page Create / Edit mode state (replaces cramped modal popup)
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentListItem | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentListItem | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("PRODUCT_OVERVIEW");
  const [projectId, setProjectId] = useState(projectScopeId ?? "");
  const [content, setContent] = useState("");
  const [targetRepoId, setTargetRepoId] = useState("NONE");
  const [repoFilePath, setRepoFilePath] = useState("");
  const [prSummary, setPrSummary] = useState("");
  const [submittingPr, setSubmittingPr] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.content.toLowerCase().includes(q) ||
        (d.project?.name ?? "").toLowerCase().includes(q) ||
        (d.project?.code ?? "").toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter]);

  const activeDoc =
    filtered.find((d) => d.id === selectedId) ?? filtered[0] ?? null;

  function openCreate() {
    setEditingDoc(null);
    setTitle("");
    setCategory("PRODUCT_OVERVIEW");
    setProjectId(projectScopeId ?? "");
    setContent("");
    setTargetRepoId("NONE");
    setRepoFilePath("");
    setPrSummary("");
    setHistoryOpen(false);
    setIsEditorOpen(true);
  }

  function openEdit(doc: DocumentListItem) {
    setEditingDoc(doc);
    setTitle(doc.title);
    setCategory(doc.category);
    setProjectId(doc.projectId ?? "NONE");
    setContent(doc.content);
    setTargetRepoId(doc.repositoryId ?? "NONE");
    setRepoFilePath(doc.filePath ?? "");
    setPrSummary("");
    setHistoryOpen(false);
    setIsEditorOpen(true);
  }

  function closeEditor() {
    setIsEditorOpen(false);
    setEditingDoc(null);
  }

  function suggestMarkdownPath(docTitle: string) {
    const slug = docTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
    return `docs/${slug || "document"}.md`;
  }

  async function handleSaveAndOpenPr() {
    if (!title.trim()) {
      toast.error("Document title is required.");
      return;
    }
    if (!content.trim()) {
      toast.error("Document content cannot be empty.");
      return;
    }
    if (targetRepoId === "NONE") {
      toast.error("Select a GitHub repository to open a Pull Request.");
      return;
    }

    const cleanPath = (repoFilePath.trim() || suggestMarkdownPath(title.trim())).replace(/^\/+/, "");
    if (!/\.(md|mdx|markdown)$/i.test(cleanPath)) {
      toast.error("Repository file path must end in .md or .mdx.");
      return;
    }

    setSubmittingPr(true);
    try {
      let docId = editingDoc?.id ?? null;
      const payload = {
        title: title.trim(),
        category,
        content,
        projectId: projectScopeId ?? projectId,
      };
      if (!docId) {
        const created = await createDocumentAction(payload);
        if (!created.ok) {
          toast.error(created.error);
          return;
        }
        docId = created.documentId;
      }

      const prRes = await proposeRepoDocPrAction(targetRepoId, {
        filePath: cleanPath,
        content,
        title: `docs: update ${cleanPath}`,
        summary: prSummary.trim() || `Update ${cleanPath} from EngOps Hub (${title.trim()})`,
        documentId: docId,
      });
      if (!prRes.ok) {
        toast.error(prRes.error);
        return;
      }

      setSelectedId(prRes.documentId || docId);
      toast.success(
        prRes.prNumber
          ? `Saved v${editingDoc ? editingDoc.version + 1 : 1} and opened GitHub PR #${prRes.prNumber}.`
          : "Saved and opened GitHub PR.",
      );
      setIsEditorOpen(false);
      setEditingDoc(null);
      router.refresh();
    } finally {
      setSubmittingPr(false);
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Document title is required.");
      return;
    }
    if (!content.trim()) {
      toast.error("Document content cannot be empty.");
      return;
    }

    startTransition(async () => {
      const payload = {
        title: title.trim(),
        category,
        content,
        projectId: projectScopeId ?? projectId,
      };
      const res = editingDoc
        ? await updateDocumentAction(editingDoc.id, payload)
        : await createDocumentAction(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if ("documentId" in res && typeof res.documentId === "string") {
        setSelectedId(res.documentId);
      }
      toast.success(editingDoc ? "Document updated." : "Document published.");
      setIsEditorOpen(false);
      setEditingDoc(null);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deletingDoc) return;
    startTransition(async () => {
      const res = await deleteDocumentAction(deletingDoc.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Document deleted.");
      setDeletingDoc(null);
      router.refresh();
    });
  }

  async function handleCopyMarkdown(doc: DocumentListItem) {
    await navigator.clipboard.writeText(doc.content);
    setCopiedId(doc.id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  // Dedicated Full-Page Markdown Editor
  if (isEditorOpen) {
    return (
      <form onSubmit={handleSave} className="space-y-6 animate-enter">
        {/* Top Editor Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeEditor}
              disabled={isPending}
              className="h-8 px-2.5 text-xs"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back to Docs
            </Button>
            <span className="h-4 w-px bg-border" />
            <span className="text-xs font-medium text-muted-foreground">
              {editingDoc ? `Editing · v${editingDoc.version}` : "New Markdown Document"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeEditor}
              disabled={isPending || submittingPr}
            >
              Cancel
            </Button>
            {repositories.length > 0 && targetRepoId !== "NONE" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending || submittingPr}
                onClick={() => void handleSaveAndOpenPr()}
              >
                {submittingPr ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitPullRequest className="mr-1.5 h-3.5 w-3.5" />
                )}
                Save &amp; Open GitHub PR
              </Button>
            )}
            <Button type="submit" size="sm" disabled={isPending || submittingPr}>
              {isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {editingDoc ? "Save Changes" : "Publish Document"}
            </Button>
          </div>
        </div>

        {/* Document Title & Non-Overlapping Metadata Bar */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="doc-title" className="text-xs text-muted-foreground">
              Document Title
            </Label>
            <Input
              id="doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Platform Architecture & Integration Specification"
              className="h-11 bg-card text-base font-medium"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Category</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as DocumentCategory)}
              >
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!projectScopeId && (
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Project</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                    <SelectValue placeholder="Select project" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Project</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code}: {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {repositories.length > 0 && (
              <div className="min-w-0 space-y-1.5">
                <Label className="text-xs text-muted-foreground">
                  GitHub Repository (Optional PR Sync)
                </Label>
                <Select
                  value={targetRepoId}
                  onValueChange={(nextId) => {
                    setTargetRepoId(nextId);
                    if (nextId !== "NONE" && !repoFilePath.trim()) {
                      setRepoFilePath(suggestMarkdownPath(title || "document"));
                    }
                  }}
                >
                  <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                    <SelectValue placeholder="Hub only (no GitHub PR)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Hub only (no GitHub PR)</SelectItem>
                    {repositories.map((repo) => (
                      <SelectItem key={repo.id} value={repo.id}>
                        {repo.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {repositories.length > 0 && targetRepoId !== "NONE" && (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-border/80 bg-muted/20 p-3 md:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="doc-repo-path" className="text-xs text-muted-foreground">
                  Repository Markdown Path
                </Label>
                <Input
                  id="doc-repo-path"
                  value={repoFilePath}
                  onChange={(e) => setRepoFilePath(e.target.value)}
                  placeholder="docs/architecture.md"
                  className="h-9 bg-card font-mono text-xs"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="doc-pr-summary" className="text-xs text-muted-foreground">
                  PR Commit Summary (optional)
                </Label>
                <Input
                  id="doc-pr-summary"
                  value={prSummary}
                  onChange={(e) => setPrSummary(e.target.value)}
                  placeholder="docs: update documentation from EngOps Hub"
                  className="h-9 bg-card text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Full-Width Markdown Editor with Toolbar & Live Preview */}
        <MarkdownEditor value={content} onChange={setContent} required />
      </form>
    );
  }

  return (
    <div className="space-y-6 animate-enter">
      {/* Open Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search docs & READMEs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-card pl-9 text-sm"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-9 w-[180px] min-w-0 bg-card text-xs">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Categories</SelectItem>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {canEdit && (
          <Button size="sm" className="h-9" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Document
          </Button>
        )}
      </div>

      {/* Clean Split Reader */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No documents yet"
          description="Create documentation or import a GitHub repository README."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Document List */}
          <div className="lg:col-span-4">
            <HairlineList>
              {filtered.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(doc.id);
                      setHistoryOpen(false);
                    }}
                    className={cn(
                      "flex w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left transition-colors",
                      isSelected ? "bg-brand-subtle" : "hover:bg-muted/35"
                    )}
                  >
                    <p
                      className={cn(
                        "line-clamp-1 text-sm font-medium",
                        isSelected ? "text-brand-text" : "text-foreground"
                      )}
                    >
                      {doc.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{CATEGORY_LABELS[doc.category]}</span>
                      {doc.project && (
                        <span className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono">
                          {doc.project.code}
                        </span>
                      )}
                      <span>v{doc.version}</span>
                    </div>
                  </button>
                );
              })}
            </HairlineList>
          </div>

          {/* Document Reader */}
          <Card className="lg:col-span-8">
            {activeDoc && (
              <>
                <CardHeader className="border-b border-border/60 pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="rounded border border-border bg-muted/50 px-2 py-0.5">
                          {CATEGORY_LABELS[activeDoc.category]}
                        </span>
                        {activeDoc.project && (
                          <span className="font-mono">{activeDoc.project.code}</span>
                        )}
                        <span>v{activeDoc.version}</span>
                        <span>· Updated {formatShortDate(activeDoc.updatedAt)}</span>
                        {activeDoc.repository && activeDoc.filePath && (
                          <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]">
                            <GitBranch className="h-3 w-3" />
                            {activeDoc.repository.fullName} · {activeDoc.filePath}
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-lg font-semibold">{activeDoc.title}</CardTitle>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {activeDoc.version > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant={historyOpen ? "default" : "outline"}
                          className="h-8 text-xs"
                          onClick={() => setHistoryOpen((prev) => !prev)}
                        >
                          <History className="mr-1.5 h-3.5 w-3.5" />
                          Versions
                        </Button>
                      )}

                      {!(historyOpen && activeDoc.version > 1) && (
                        <>
                          {/* Preview / Raw Markdown Toggle */}
                          <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
                            <button
                              type="button"
                              onClick={() => setReaderViewMode("preview")}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                                readerViewMode === "preview"
                                  ? "bg-brand-subtle text-brand-text"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => setReaderViewMode("raw")}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                                readerViewMode === "raw"
                                  ? "bg-brand-subtle text-brand-text"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Code2 className="h-3.5 w-3.5" />
                              Raw
                            </button>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => void handleCopyMarkdown(activeDoc)}
                          >
                            {copiedId === activeDoc.id ? (
                              <Check className="mr-1.5 h-3.5 w-3.5 text-status-success" />
                            ) : (
                              <Copy className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            {copiedId === activeDoc.id ? "Copied" : "Copy"}
                          </Button>
                        </>
                      )}

                      {canEdit && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => openEdit(activeDoc)}
                          >
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                            onClick={() => setDeletingDoc(activeDoc)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-5">
                  {historyOpen && activeDoc.version > 1 ? (
                    <DocVersionHistoryPanel
                      key={activeDoc.id}
                      documentId={activeDoc.id}
                      projectId={activeDoc.projectId}
                      currentVersion={activeDoc.version}
                      canEdit={canEdit}
                      embedded
                      onRestored={(nextVersion) => {
                        toast.success(`Restored document to v${nextVersion}.`);
                        setHistoryOpen(false);
                        router.refresh();
                      }}
                      onError={(msg) => toast.error(msg)}
                      onClose={() => setHistoryOpen(false)}
                    />
                  ) : readerViewMode === "preview" ? (
                    <MarkdownRenderer content={activeDoc.content} />
                  ) : (
                    <pre className="whitespace-pre-wrap rounded-lg border border-border/70 bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground">
                      {activeDoc.content}
                    </pre>
                  )}
                </CardContent>
              </>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        onOpenChange={(open) => {
          if (!open) setDeletingDoc(null);
        }}
        title={`Delete "${deletingDoc?.title ?? ""}"?`}
        description="This permanently deletes this document and its revision history."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        isPending={isPending}
      />
    </div>
  );
}
