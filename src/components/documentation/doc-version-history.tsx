"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Code2, Eye, History, Loader2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import {
  fetchDocumentRevisionsAction,
  restoreDocumentRevisionAction,
} from "@/lib/actions/documentation";
import { formatRelativeTime } from "@/lib/constants";
import type { DocumentRevisionItem } from "@/lib/services/operations";
import { cn } from "@/lib/utils";

interface DocVersionHistoryPanelProps {
  documentId: string;
  projectId?: string | null;
  currentVersion: number;
  canEdit: boolean;
  embedded?: boolean;
  onRestored: (nextVersion: number, content: string) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

export function DocVersionHistoryPanel({
  documentId,
  projectId,
  currentVersion,
  canEdit,
  embedded = false,
  onRestored,
  onError,
  onClose,
}: DocVersionHistoryPanelProps) {
  const [loading, setLoading] = useState(true);
  const [revisions, setRevisions] = useState<DocumentRevisionItem[]>([]);
  const [selectedRevId, setSelectedRevId] = useState<string>("");
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let cancelled = false;
    void fetchDocumentRevisionsAction(documentId).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        onErrorRef.current?.(res.error);
        setLoading(false);
        return;
      }
      setRevisions(res.data.revisions);
      setSelectedRevId(res.data.revisions[0]?.id ?? "");
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const activeRevision =
    revisions.find((r) => r.id === selectedRevId) ?? revisions[0] ?? null;

  async function handleRestore(rev: DocumentRevisionItem) {
    setRestoringId(rev.id);
    try {
      const res = await restoreDocumentRevisionAction(documentId, rev.id, projectId);
      if (!res.ok) {
        onError?.(res.error);
        return;
      }
      onRestored(res.doc.version, res.doc.content);
    } finally {
      setRestoringId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading version history...
      </div>
    );
  }

  if (revisions.length === 0) {
    return (
      <div className="py-6 text-xs text-muted-foreground">
        No saved versions found for this document yet.
      </div>
    );
  }

  return (
    <div
      className={cn(
        "space-y-4 text-xs",
        !embedded && "rounded-lg border border-border bg-card p-4",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <History className="h-3.5 w-3.5 text-brand-text" />
          <span className="font-semibold text-foreground">Version History</span>
          <span className="text-[11px] text-muted-foreground">
            {revisions.length} saved version{revisions.length === 1 ? "" : "s"}
          </span>
        </div>
        {onClose && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={onClose}
          >
            <ArrowLeft className="mr-1 h-3 w-3" />
            Back to document
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border lg:col-span-4">
          {revisions.map((rev) => {
            const isSelected = activeRevision?.id === rev.id;
            const isCurrent = rev.version === currentVersion;
            return (
              <button
                key={rev.id}
                type="button"
                onClick={() => setSelectedRevId(rev.id)}
                className={cn(
                  "flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors",
                  isSelected ? "bg-brand-subtle" : "hover:bg-muted/35",
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono font-semibold text-foreground">
                    v{rev.version}
                  </span>
                  {isCurrent && (
                    <Badge variant="outline" className="text-[10px]">
                      Current
                    </Badge>
                  )}
                </div>
                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                  {rev.summary || `Revision v${rev.version}`}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {rev.editedBy?.name ?? "System"} · {formatRelativeTime(rev.createdAt)}
                </p>
              </button>
            );
          })}
        </div>

        <div className="space-y-3 lg:col-span-8">
          {activeRevision && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">
                    v{activeRevision.version}
                    {activeRevision.summary ? ` — ${activeRevision.summary}` : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {activeRevision.editedBy?.name ?? "System"} ·{" "}
                    {formatRelativeTime(activeRevision.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("preview")}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium",
                        viewMode === "preview"
                          ? "bg-brand-subtle text-brand-text"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Eye className="h-3 w-3" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("raw")}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium",
                        viewMode === "raw"
                          ? "bg-brand-subtle text-brand-text"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Code2 className="h-3 w-3" />
                      Raw
                    </button>
                  </div>

                  {canEdit &&
                    !activeRevision.id.startsWith("snapshot-") &&
                    activeRevision.version !== currentVersion && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={restoringId === activeRevision.id}
                        onClick={() => void handleRestore(activeRevision)}
                      >
                        {restoringId === activeRevision.id ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="mr-1 h-3 w-3" />
                        )}
                        Restore v{activeRevision.version}
                      </Button>
                    )}
                </div>
              </div>

              {viewMode === "preview" ? (
                <div className="max-h-80 overflow-y-auto rounded-md border border-border bg-background p-4">
                  <MarkdownRenderer content={activeRevision.content} />
                </div>
              ) : (
                <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground">
                  {activeRevision.content}
                </pre>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
