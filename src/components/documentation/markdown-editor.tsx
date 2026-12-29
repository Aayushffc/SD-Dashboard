"use client";

import { useRef, useState } from "react";
import {
  Bold,
  Code,
  Columns2,
  Eye,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  PencilLine,
  Quote,
  Strikethrough,
  Table2,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { cn } from "@/lib/utils";

type EditorMode = "write" | "split" | "preview";

interface MarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  required?: boolean;
}

type ToolbarActionSpec =
  | { label: string; icon: typeof Bold; kind: "prefix"; prefix: string; fallback: string }
  | { label: string; icon: typeof Bold; kind: "wrap"; prefix: string; suffix: string; fallback: string }
  | { label: string; icon: typeof Bold; kind: "block"; snippet: string };

const TOOLBAR_GROUPS: ToolbarActionSpec[][] = [
  [
    { label: "Heading 1", icon: Heading1, kind: "prefix", prefix: "# ", fallback: "Heading 1" },
    { label: "Heading 2", icon: Heading2, kind: "prefix", prefix: "## ", fallback: "Heading 2" },
    { label: "Heading 3", icon: Heading3, kind: "prefix", prefix: "### ", fallback: "Heading 3" },
  ],
  [
    { label: "Bold (Ctrl+B)", icon: Bold, kind: "wrap", prefix: "**", suffix: "**", fallback: "bold text" },
    { label: "Italic (Ctrl+I)", icon: Italic, kind: "wrap", prefix: "*", suffix: "*", fallback: "italic text" },
    { label: "Strikethrough", icon: Strikethrough, kind: "wrap", prefix: "~~", suffix: "~~", fallback: "strikethrough" },
    { label: "Inline Code", icon: Code, kind: "wrap", prefix: "`", suffix: "`", fallback: "code" },
  ],
  [
    { label: "Bullet List", icon: List, kind: "prefix", prefix: "- ", fallback: "List item" },
    { label: "Numbered List", icon: ListOrdered, kind: "prefix", prefix: "1. ", fallback: "First item" },
    { label: "Checklist", icon: ListChecks, kind: "prefix", prefix: "- [ ] ", fallback: "Action item" },
    { label: "Blockquote", icon: Quote, kind: "prefix", prefix: "> ", fallback: "Important note" },
  ],
  [
    { label: "Link (Ctrl+K)", icon: Link2, kind: "wrap", prefix: "[", suffix: "](https://)", fallback: "link text" },
    { label: "Code Block", icon: FileCode2, kind: "block", snippet: "```ts\n// code block\n```" },
    {
      label: "Table",
      icon: Table2,
      kind: "block",
      snippet: "| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |",
    },
    { label: "Divider", icon: Minus, kind: "block", snippet: "---" },
  ],
];

export function MarkdownEditor({
  value,
  onChange,
  placeholder = "Write your documentation in Markdown...",
  required = false,
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<EditorMode>("write");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function wrapSelection(prefix: string, suffix: string, fallbackText: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value ? "\n" : ""}${prefix}${fallbackText}${suffix}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const inner = selected || fallbackText;
    const next = value.slice(0, start) + prefix + inner + suffix + value.slice(end);
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + inner.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  }

  function prefixLines(linePrefix: string, fallbackText: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value ? "\n" : ""}${linePrefix}${fallbackText}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const nextNewline = value.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;

    const block = value.slice(lineStart, lineEnd) || fallbackText;
    const updatedBlock = block
      .split("\n")
      .map((line, idx) => {
        if (linePrefix === "1. ") {
          return `${idx + 1}. ${line.replace(/^\d+\.\s+/, "")}`;
        }
        return line.startsWith(linePrefix) ? line : `${linePrefix}${line}`;
      })
      .join("\n");

    const next = value.slice(0, lineStart) + updatedBlock + value.slice(lineEnd);
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + updatedBlock.length);
    });
  }

  function insertBlock(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value ? "\n\n" : ""}${snippet}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const padBefore = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const padAfter = after && !after.startsWith("\n") ? "\n\n" : "";

    const next = before + padBefore + snippet + padAfter + after;
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const pos = before.length + padBefore.length + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === "b") {
      e.preventDefault();
      wrapSelection("**", "**", "bold text");
    } else if (key === "i") {
      e.preventDefault();
      wrapSelection("*", "*", "italic text");
    } else if (key === "k") {
      e.preventDefault();
      wrapSelection("[", "](https://)", "link text");
    }
  }

  function handleToolbarAction(action: ToolbarActionSpec) {
    if (action.kind === "prefix") {
      prefixLines(action.prefix, action.fallback);
    } else if (action.kind === "wrap") {
      wrapSelection(action.prefix, action.suffix, action.fallback);
    } else {
      insertBlock(action.snippet);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {/* Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/30 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {TOOLBAR_GROUPS.map((group, groupIdx) => (
            <div key={groupIdx} className="flex items-center gap-0.5">
              {groupIdx > 0 && <span className="mx-1 h-4 w-px bg-border" />}
              {group.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    title={action.label}
                    aria-label={action.label}
                    disabled={mode === "preview"}
                    onClick={() => handleToolbarAction(action)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Write / Split / Preview Mode Switcher */}
        <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
          <button
            type="button"
            onClick={() => setMode("write")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              mode === "write"
                ? "bg-brand-subtle text-brand-text"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <PencilLine className="h-3.5 w-3.5" />
            Write
          </button>
          <button
            type="button"
            onClick={() => setMode("split")}
            className={cn(
              "hidden cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors lg:inline-flex",
              mode === "split"
                ? "bg-brand-subtle text-brand-text"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Split
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              mode === "preview"
                ? "bg-brand-subtle text-brand-text"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
        </div>
      </div>

      {/* Editor / Preview Body */}
      <div
        className={cn(
          "grid min-h-[480px]",
          mode === "split" ? "lg:grid-cols-2 lg:divide-x lg:divide-border" : "grid-cols-1"
        )}
      >
        {mode !== "preview" && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            required={required}
            className="min-h-[480px] w-full resize-y border-0 bg-transparent p-4 font-mono text-[13px] leading-relaxed text-foreground outline-none placeholder:text-foreground/40 dark:placeholder:text-foreground/35"
          />
        )}

        {mode !== "write" && (
          <div className="min-h-[480px] overflow-y-auto bg-background/35 p-5">
            <MarkdownRenderer content={value} />
          </div>
        )}
      </div>

      {/* Footer Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-3.5 py-1.5 text-[11px] text-muted-foreground">
        <span>Markdown supported · Ctrl+B bold · Ctrl+I italic · Ctrl+K link</span>
        <span className="font-mono">
          {value.length} chars · {value.trim() ? value.trim().split(/\s+/).length : 0} words
        </span>
      </div>
    </div>
  );
}
