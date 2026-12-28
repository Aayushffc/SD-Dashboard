"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:")
  ) {
    return true;
  }
  return false;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Order: inline code, images, links, bold+italic, bold, italic, strikethrough
  const tokenRegex =
    /(`[^`\n]+`|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|~~[^~\n]+~~)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("![")) {
      const m = token.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
      if (m && isSafeHref(m[2])) {
        nodes.push(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={key}
            src={m[2]}
            alt={m[1]}
            title={m[3] || undefined}
            className="my-2 max-w-full rounded-lg border border-border"
          />
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("[")) {
      const m = token.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
      if (m && isSafeHref(m[2])) {
        const external = m[2].startsWith("http");
        nodes.push(
          <a
            key={key}
            href={m[2]}
            title={m[3] || undefined}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            className="font-medium text-brand-text underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
          >
            {renderInline(m[1], `${key}-lbl`)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("***") && token.endsWith("***")) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          <em>{renderInline(token.slice(3, -3), `${key}-bi`)}</em>
        </strong>
      );
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(
        <del key={key} className="text-muted-foreground line-through">
          {renderInline(token.slice(2, -2), `${key}-s`)}
        </del>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="my-4 overflow-hidden rounded-lg border border-border bg-muted/35">
      <div className="flex items-center justify-between border-b border-border/70 bg-muted/50 px-3 py-1.5">
        <span className="font-mono text-[11px] text-muted-foreground">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-status-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|");
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

export function MarkdownRenderer({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return (
      <p className={cn("text-sm italic text-muted-foreground", className)}>
        Nothing to preview yet. Start writing Markdown in the editor.
      </p>
    );
  }

  const lines = normalized.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = line.match(/^\s*(```|~~~)(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const language = fenceMatch[2].trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <CodeBlock key={`code-${i}`} language={language} code={codeLines.join("\n")} />
      );
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-border/80" />);
      i += 1;
      continue;
    }

    // ATX Headings (# .. ######)
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const key = `h-${i}`;
      const clsByLevel: Record<number, string> = {
        1: "mt-6 mb-3 border-b border-border/70 pb-2 text-2xl font-semibold tracking-tight text-foreground first:mt-0",
        2: "mt-6 mb-2.5 border-b border-border/50 pb-1.5 text-xl font-semibold tracking-tight text-foreground first:mt-0",
        3: "mt-5 mb-2 text-base font-semibold text-foreground first:mt-0",
        4: "mt-4 mb-1.5 text-sm font-semibold text-foreground first:mt-0",
        5: "mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-foreground first:mt-0",
        6: "mt-3 mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground first:mt-0",
      };
      const children = renderInline(text, key);
      if (level === 1) blocks.push(<h1 key={key} className={clsByLevel[1]}>{children}</h1>);
      else if (level === 2) blocks.push(<h2 key={key} className={clsByLevel[2]}>{children}</h2>);
      else if (level === 3) blocks.push(<h3 key={key} className={clsByLevel[3]}>{children}</h3>);
      else if (level === 4) blocks.push(<h4 key={key} className={clsByLevel[4]}>{children}</h4>);
      else if (level === 5) blocks.push(<h5 key={key} className={clsByLevel[5]}>{children}</h5>);
      else blocks.push(<h6 key={key} className={clsByLevel[6]}>{children}</h6>);
      i += 1;
      continue;
    }

    // GFM Table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      const bodyRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        bodyRows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-muted/45">
              <tr>
                {headers.map((h, colIdx) => (
                  <th key={colIdx} className="px-3.5 py-2 font-semibold text-foreground">
                    {renderInline(h, `th-${i}-${colIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {bodyRows.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-muted/20">
                  {headers.map((_, colIdx) => (
                    <td key={colIdx} className="px-3.5 py-2 text-foreground/90">
                      {renderInline(row[colIdx] ?? "", `td-${i}-${rowIdx}-${colIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-4 border-l-3 border-brand/50 bg-muted/25 py-2 pl-4 pr-3 text-sm italic text-muted-foreground"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className={idx > 0 ? "mt-1.5" : undefined}>
              {renderInline(ql, `bq-${i}-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered or Task List
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { text: string; checked?: boolean }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*+]\s+/, "");
        const taskMatch = raw.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          items.push({ text: taskMatch[2], checked: taskMatch[1].toLowerCase() === "x" });
        } else {
          items.push({ text: raw });
        }
        i += 1;
      }
      const hasTasks = items.some((it) => it.checked !== undefined);
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={cn(
            "my-3 space-y-1.5 text-sm leading-relaxed text-foreground/90",
            hasTasks ? "list-none pl-1" : "list-disc pl-5"
          )}
        >
          {items.map((item, idx) => (
            <li key={idx} className={item.checked !== undefined ? "flex items-start gap-2" : undefined}>
              {item.checked !== undefined && (
                <input
                  type="checkbox"
                  checked={item.checked}
                  readOnly
                  className="mt-1 h-3.5 w-3.5 rounded border-border accent-brand"
                />
              )}
              <span>{renderInline(item.text, `ul-${i}-${idx}`)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered List
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (consume consecutive non-block lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(```|~~~|#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+|(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(
        lines[i]
      ) &&
      !(lines[i].includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="my-3 text-sm leading-relaxed text-foreground/90 first:mt-0">
        {renderInline(paraLines.join(" "), `p-${i}`)}
      </p>
    );
  }

  return <div className={cn("min-w-0 break-words", className)}>{blocks}</div>;
}
