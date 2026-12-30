"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function parseTechList(value: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of value.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(trimmed);
  }
  return items;
}

export function TechStackInput({
  value,
  onChange,
  placeholder = "Add technology (e.g. Node, Flutter)",
  disabled = false,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const items = useMemo(() => parseTechList(value), [value]);

  function addDraft(rawInput = draft) {
    const candidates = parseTechList(rawInput);
    if (candidates.length === 0) return;
    const merged = [...items];
    const seen = new Set(merged.map((i) => i.toLowerCase()));
    for (const c of candidates) {
      if (!seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        merged.push(c);
      }
    }
    onChange(merged.join(", "));
    setDraft("");
  }

  function removeItem(target: string) {
    const next = items.filter((item) => item.toLowerCase() !== target.toLowerCase());
    onChange(next.join(", "));
  }

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          value={draft}
          disabled={disabled}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(",")) {
              addDraft(val);
            } else {
              setDraft(val);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addDraft();
            }
          }}
          placeholder={placeholder}
          className="h-9 min-w-0 flex-1"
        />
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={disabled || !draft.trim()}
          onClick={() => addDraft()}
          aria-label="Add technology"
          title="Add technology"
          className="h-9 w-9 shrink-0"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((tech) => (
            <span
              key={tech}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground"
            >
              <span>{tech}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeItem(tech)}
                  aria-label={`Remove ${tech}`}
                  className="cursor-pointer rounded-sm text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function TechStackBadges({
  value,
  max,
}: {
  value: string | null | undefined;
  max?: number;
}) {
  const items = useMemo(() => (value ? parseTechList(value) : []), [value]);
  if (items.length === 0) return null;
  const visible = max ? items.slice(0, max) : items;
  const remaining = items.length - visible.length;

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {visible.map((tech) => (
        <span
          key={tech}
          className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground"
        >
          {tech}
        </span>
      ))}
      {remaining > 0 && (
        <span className="font-mono text-[10.5px] text-muted-foreground">+{remaining}</span>
      )}
    </span>
  );
}
