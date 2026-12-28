"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Info,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { fetchGitHubRepoFileAction } from "@/lib/actions/operations";
import { cn } from "@/lib/utils";

export interface RepoIndexedFileItem {
  id: string;
  path: string;
  extension: string;
  fileType: string;
  lastCommitSha: string | null;
}

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  file?: RepoIndexedFileItem;
  children: TreeNode[];
}

function buildFileTree(files: RepoIndexedFileItem[]): TreeNode[] {
  interface MutableNode {
    name: string;
    path: string;
    isFolder: boolean;
    file?: RepoIndexedFileItem;
    childMap: Map<string, MutableNode>;
  }

  const root = new Map<string, MutableNode>();

  for (const file of files) {
    const parts = file.path.split("/").filter(Boolean);
    let currentMap = root;
    let currentPath = "";

    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isLast = i === parts.length - 1;

      let existing = currentMap.get(part);
      if (!existing) {
        existing = {
          name: part,
          path: currentPath,
          isFolder: !isLast,
          file: isLast ? file : undefined,
          childMap: new Map<string, MutableNode>(),
        };
        currentMap.set(part, existing);
      } else if (!isLast) {
        existing.isFolder = true;
      }
      currentMap = existing.childMap;
    }
  }

  const sortNodes = (map: Map<string, MutableNode>): TreeNode[] =>
    Array.from(map.values())
      .map((node) => ({
        name: node.name,
        path: node.path,
        isFolder: node.isFolder,
        file: node.file,
        children: sortNodes(node.childMap),
      }))
      .sort((a, b) => {
        if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

  return sortNodes(root);
}

export function InfoTipButton({
  title,
  description,
  className,
}: {
  title: string;
  description: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("inline-flex flex-col", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={title}
        aria-label={title}
        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="mt-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-semibold text-foreground">{title}: </span>
              {description}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function MarkdownDocPreviewBox({
  path,
  content,
  onClose,
}: {
  path: string;
  content: string;
  onClose: () => void;
}) {
  const isMarkdown = /\.(md|mdx|markdown)$/i.test(path);
  const [mode, setMode] = useState<"rendered" | "raw">(isMarkdown ? "rendered" : "raw");
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="space-y-2.5 rounded-md border border-border bg-muted/20 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
        <span className="min-w-0 truncate font-mono font-medium text-foreground">
          {path}
        </span>
        <div className="flex items-center gap-1.5">
          {isMarkdown && (
            <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setMode("rendered")}
                className={cn(
                  "cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  mode === "rendered"
                    ? "bg-brand-subtle text-brand-text"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Preview
              </button>
              <button
                type="button"
                onClick={() => setMode("raw")}
                className={cn(
                  "cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  mode === "raw"
                    ? "bg-brand-subtle text-brand-text"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Raw
              </button>
            </div>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={() => void handleCopy()}
          >
            {copied ? (
              <Check className="mr-1 h-3 w-3 text-status-success" />
            ) : (
              <Copy className="mr-1 h-3 w-3" />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px]"
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>

      {isMarkdown && mode === "rendered" ? (
        <div className="max-h-96 overflow-y-auto rounded-md border border-border/60 bg-card p-4">
          <MarkdownRenderer content={content} />
        </div>
      ) : (
        <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-md border border-border/60 bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {content}
        </pre>
      )}
    </div>
  );
}

export function RepoFileTreeViewer({
  repositoryId,
  files,
  onError,
}: {
  repositoryId: string;
  files: RepoIndexedFileItem[];
  onError: (message: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [activeFile, setActiveFile] = useState<{ path: string; content: string } | null>(null);
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((f) => {
      if (typeFilter !== "ALL" && f.fileType !== typeFilter) return false;
      if (q && !f.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, searchQuery, typeFilter]);

  const treeNodes = useMemo(
    () => buildFileTree(filteredFiles.slice(0, 350)),
    [filteredFiles],
  );

  const forceExpandAll = Boolean(searchQuery.trim() || typeFilter !== "ALL");

  function toggleFolder(folderPath: string) {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  }

  async function handleOpenFile(filePath: string) {
    setLoadingFilePath(filePath);
    try {
      const res = await fetchGitHubRepoFileAction(repositoryId, filePath);
      if (!res.ok) {
        onError(res.error);
        return;
      }
      setActiveFile(res.file);
    } finally {
      setLoadingFilePath(null);
    }
  }

  function renderNode(node: TreeNode, depth: number) {
    const isExpanded = forceExpandAll || expandedFolders.has(node.path);

    if (node.isFolder) {
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft: `${depth * 14 + 10}px` }}
            className="flex w-full cursor-pointer items-center gap-1.5 py-1.5 pr-3 text-left text-xs transition-colors hover:bg-muted/40"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-brand-text" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate font-mono font-medium text-foreground">
              {node.name}
            </span>
            <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">
              {node.children.length}
            </span>
          </button>
          {isExpanded && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const isSelected = activeFile?.path === node.path;
    const isMd = /\.(md|mdx|markdown)$/i.test(node.name);

    return (
      <button
        key={node.path}
        type="button"
        onClick={() => void handleOpenFile(node.path)}
        style={{ paddingLeft: `${depth * 14 + 28}px` }}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 py-1.5 pr-3 text-left text-xs transition-colors",
          isSelected ? "bg-brand-subtle/70 text-foreground" : "hover:bg-muted/35",
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {loadingFilePath === node.path ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
          ) : isMd ? (
            <FileText className="h-3.5 w-3.5 shrink-0 text-brand-text" />
          ) : (
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate font-mono text-foreground">{node.name}</span>
        </div>
        {node.file && (
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge variant="outline" className="font-mono text-[10px]">
              {node.file.fileType}
            </Badge>
            {node.file.lastCommitSha && (
              <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                {node.file.lastCommitSha.slice(0, 7)}
              </span>
            )}
          </div>
        )}
      </button>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search files or folders (e.g. auth, prisma, controller)..."
            className="h-8 pl-8 font-mono text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {["ALL", "SOURCE", "TEST", "DOC", "CONFIG", "WORKFLOW"].map((ft) => (
            <Button
              key={ft}
              size="sm"
              variant={typeFilter === ft ? "default" : "outline"}
              className="h-7 px-2.5 text-[11px]"
              onClick={() => setTypeFilter(ft)}
            >
              {ft}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div
          className={cn(
            "max-h-96 divide-y divide-border/50 overflow-y-auto rounded-md border border-border",
            activeFile ? "lg:col-span-5" : "lg:col-span-12",
          )}
        >
          {treeNodes.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              No files match the active filter.
            </p>
          ) : (
            treeNodes.map((node) => renderNode(node, 0))
          )}
        </div>

        {activeFile && (
          <div className="lg:col-span-7">
            <MarkdownDocPreviewBox
              path={activeFile.path}
              content={activeFile.content}
              onClose={() => setActiveFile(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
