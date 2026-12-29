"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FlaskConical,
  GitBranch,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptySection } from "@/components/shared/hairline-list";
import { promoteDiscoveredTestsAction } from "@/lib/actions/qa";
import { formatRelativeTime } from "@/lib/constants";
import type { DiscoveredTestItem } from "@/lib/services/qa";

interface DiscoveredTestsTreeProps {
  tests: DiscoveredTestItem[];
  suites?: Array<{ id: string; code: string; name: string }>;
  canWriteQa?: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

interface SuiteTreeNode {
  name: string;
  children: Map<string, SuiteTreeNode>;
  tests: DiscoveredTestItem[];
}

function buildSuiteTree(items: DiscoveredTestItem[]): SuiteTreeNode {
  const root: SuiteTreeNode = { name: "", children: new Map(), tests: [] };
  for (const item of items) {
    let cursor = root;
    for (const seg of item.suitePath) {
      let child = cursor.children.get(seg);
      if (!child) {
        child = { name: seg, children: new Map(), tests: [] };
        cursor.children.set(seg, child);
      }
      cursor = child;
    }
    cursor.tests.push(item);
  }
  return root;
}

function modifierBadgeClass(modifier: string): string {
  switch (modifier) {
    case "SKIPPED":
    case "DISABLED":
      return "border-status-warning/40 bg-status-warning/10 text-status-warning";
    case "FOCUSED":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "TODO":
      return "border-border bg-muted/40 text-muted-foreground";
    default:
      return "border-status-success/30 bg-status-success/10 text-status-success";
  }
}

function SuiteBranchView({
  node,
  depth,
  selectedIds,
  canSelect,
  onToggleSelect,
}: {
  node: SuiteTreeNode;
  depth: number;
  selectedIds: Set<string>;
  canSelect: boolean;
  onToggleSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const childSuites = Array.from(node.children.values());

  return (
    <div className={depth > 0 ? "border-l border-border/60 pl-3.5" : ""}>
      {node.name && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex cursor-pointer items-center gap-1.5 py-1 text-left text-xs font-semibold text-foreground hover:text-brand-text"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          <span>{node.name}</span>
        </button>
      )}

      {(!node.name || expanded) && (
        <div className="space-y-1">
          {node.tests.map((tc) => {
            const checked = selectedIds.has(tc.id);
            const modLabel =
              tc.modifier === "NORMAL" ? "Automated" : tc.modifier;
            return (
              <div
                key={tc.versionId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/35"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {canSelect && (
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSelect(tc.id)}
                      className="cursor-pointer"
                    />
                  )}
                  <span className="truncate font-medium text-foreground">
                    {tc.title}
                  </span>
                  {tc.isParameterized && (
                    <Badge variant="outline" className="text-[10px]">
                      Parameterized
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${modifierBadgeClass(tc.modifier)}`}
                  >
                    {modLabel}
                  </Badge>
                  {tc.qaMappings.map((m) => (
                    <Badge
                      key={m.id}
                      variant="secondary"
                      className="font-mono text-[10px]"
                    >
                      {m.qaTestCase.code}
                    </Badge>
                  ))}
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  {tc.lineNumber && <span>L{tc.lineNumber}</span>}
                  {tc.commitSha && <span>{tc.commitSha.slice(0, 7)}</span>}
                </div>
              </div>
            );
          })}

          {childSuites.map((child) => (
            <SuiteBranchView
              key={child.name}
              node={child}
              depth={depth + 1}
              selectedIds={selectedIds}
              canSelect={canSelect}
              onToggleSelect={onToggleSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function DiscoveredTestsTree({
  tests,
  suites = [],
  canWriteQa = false,
  onSuccess,
  onError,
}: DiscoveredTestsTreeProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [frameworkFilter, setFrameworkFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetSuiteId, setTargetSuiteId] = useState("NONE");
  const [promoting, setPromoting] = useState(false);

  const branches = useMemo(
    () => Array.from(new Set(tests.map((t) => t.branch))).sort(),
    [tests],
  );
  const frameworks = useMemo(
    () => Array.from(new Set(tests.map((t) => t.framework))).sort(),
    [tests],
  );
  const categories = useMemo(
    () => Array.from(new Set(tests.map((t) => t.testCategory))).sort(),
    [tests],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (branchFilter !== "ALL" && t.branch !== branchFilter) return false;
      if (categoryFilter !== "ALL" && t.testCategory !== categoryFilter) return false;
      if (frameworkFilter !== "ALL" && t.framework !== frameworkFilter) return false;
      if (q) {
        const hay = `${t.fullTitle} ${t.filePath} ${t.framework}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tests, branchFilter, categoryFilter, frameworkFilter, search]);

  const groupedByFile = useMemo(() => {
    const map = new Map<string, DiscoveredTestItem[]>();
    for (const item of filtered) {
      const repoLabel = item.repository?.fullName
        ? `${item.repository.fullName} :: ${item.filePath}`
        : item.filePath;
      const list = map.get(repoLabel) ?? [];
      list.push(item);
      map.set(repoLabel, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function toggleId(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handlePromote() {
    if (selectedIds.length === 0) return;
    setPromoting(true);
    try {
      const res = await promoteDiscoveredTestsAction({
        discoveredTestIds: selectedIds,
        suiteId: targetSuiteId === "NONE" ? null : targetSuiteId,
      });
      if (!res.ok) {
        onError?.(res.error);
        return;
      }
      setSelectedIds([]);
      onSuccess?.(
        `Promoted ${res.createdCount} new QA case(s)` +
          (res.reusedCount > 0 ? ` (${res.reusedCount} linked to existing cases).` : "."),
      );
      router.refresh();
    } finally {
      setPromoting(false);
    }
  }

  if (tests.length === 0) {
    return (
      <EmptySection
        icon={FlaskConical}
        title="No individual test cases discovered yet"
        description="Click Sync inside a connected repository to parse unit, integration, API, and E2E test suites."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by test title, suite, or file path..."
            className="h-8.5 pl-8 text-xs"
          />
        </div>

        {branches.length > 1 && (
          <div className="w-36 min-w-0">
            <Select value={branchFilter} onValueChange={setBranchFilter}>
              <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue placeholder="Branch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Branches</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b} value={b}>{b}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="w-36 min-w-0">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Types</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-36 min-w-0">
          <Select value={frameworkFilter} onValueChange={setFrameworkFilter}>
            <SelectTrigger className="h-8.5 w-full min-w-0 text-xs [&>span]:truncate">
              <SelectValue placeholder="Framework" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Frameworks</SelectItem>
              {frameworks.map((f) => (
                <SelectItem key={f} value={f}>{f}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {canWriteQa && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs">
          <span className="font-medium text-foreground">
            {selectedIds.length} test(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {suites.length > 0 && (
              <div className="w-44 min-w-0">
                <Select value={targetSuiteId} onValueChange={setTargetSuiteId}>
                  <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                    <SelectValue placeholder="No suite" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No suite (Cases only)</SelectItem>
                    {suites.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              disabled={promoting}
              onClick={() => void handlePromote()}
            >
              {promoting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" />
              )}
              Promote to QA Cases
            </Button>
          </div>
        </div>
      )}

      {groupedByFile.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
          No discovered tests match your current filters.
        </p>
      ) : (
        <div className="space-y-3">
          {groupedByFile.map(([fileKey, fileTests]) => {
            const first = fileTests[0];
            const tree = buildSuiteTree(fileTests);
            return (
              <div
                key={fileKey}
                className="space-y-2 rounded-[10px] border border-border bg-card p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-brand-text" />
                    <span className="truncate font-mono text-xs font-semibold text-foreground">
                      {first.filePath}
                    </span>
                    {first.repository?.fullName && (
                      <span className="text-[11px] text-muted-foreground">
                        ({first.repository.fullName})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <Badge variant="outline" className="text-[10px]">
                      {first.testCategory}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {first.framework}
                      {first.frameworkConfidence === "AMBIGUOUS" ? " (ambiguous)" : ""}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <GitBranch className="h-3 w-3" />
                      {first.branch}
                    </span>
                    <span className="text-muted-foreground">
                      · {fileTests.length} discovered · {formatRelativeTime(first.discoveredAt)}
                    </span>
                  </div>
                </div>

                <SuiteBranchView
                  node={tree}
                  depth={0}
                  selectedIds={selectedSet}
                  canSelect={canWriteQa}
                  onToggleSelect={toggleId}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
