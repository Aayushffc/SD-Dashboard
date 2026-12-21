"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  LayoutGrid,
  Network,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleStatusBadge } from "@/components/shared/status-badge";
import {
  ModuleFormDialog,
  type ModuleFormInitialData,
} from "@/components/modules/module-form-dialog";
import { cn } from "@/lib/utils";
import type { ModuleStatus, Priority } from "@/lib/domain-types";

export interface ModuleSubmoduleSummary {
  id: string;
  name: string;
  description: string;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
}

export interface ModuleListItem {
  id: string;
  code: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  purpose: string;
  objectives: string | null;
  dependenciesNote?: string | null;
  status: ModuleStatus;
  priority: Priority;
  progress: number;
  ownerId: string | null;
  releaseId: string | null;
  owner: { id: string; name: string; designation: string | null } | null;
  release: { id: string; code: string; name: string } | null;
  submodules?: ModuleSubmoduleSummary[];
  _count: {
    submodules: number;
    requirements: number;
    tasks: number;
    decisions: number;
  };
}

interface ModulesCatalogueProps {
  modules: ModuleListItem[];
  users: { id: string; name: string }[];
  releases: { id: string; code: string; name: string }[];
  canEdit: boolean;
}

function statusDotClass(status: ModuleStatus) {
  if (status === "COMPLETED") return "bg-emerald-500";
  if (status === "IN_PROGRESS" || status === "IN_REVIEW") return "bg-sky-500";
  if (status === "ON_HOLD") return "bg-amber-500";
  return "bg-muted-foreground/40";
}

// Fixed SVG graph layout coordinates (viewBox 720 x 360)
const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  "MOD-E": { x: 40, y: 55 },
  "MOD-B": { x: 40, y: 205 },
  "MOD-A": { x: 265, y: 55 },
  "MOD-C": { x: 265, y: 205 },
  "MOD-D": { x: 490, y: 55 },
  "MOD-F": { x: 490, y: 205 },
};

const GRAPH_EDGES: [string, string][] = [
  ["MOD-E", "MOD-A"],
  ["MOD-E", "MOD-C"],
  ["MOD-B", "MOD-A"],
  ["MOD-B", "MOD-C"],
  ["MOD-A", "MOD-F"],
  ["MOD-C", "MOD-D"],
  ["MOD-C", "MOD-F"],
  ["MOD-D", "MOD-F"],
];

export function ModulesCatalogue({
  modules,
  users,
  releases,
  canEdit,
}: ModulesCatalogueProps) {
  const [viewMode, setViewMode] = useState<"graph" | "grid">("graph");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ModuleFormInitialData | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(modules[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.shortDescription.toLowerCase().includes(q)
    );
  }, [modules, search]);

  const positionedNodes = useMemo(() => {
    return filtered.map((mod, idx) => {
      const preset = NODE_POSITIONS[mod.code];
      if (preset) return { mod, ...preset };
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      return { mod, x: 40 + col * 225, y: 55 + row * 150 };
    });
  }, [filtered]);

  const posByCode = useMemo(() => {
    const map = new Map<string, { id: string; x: number; y: number }>();
    for (const item of positionedNodes) {
      map.set(item.mod.code, { id: item.mod.id, x: item.x, y: item.y });
    }
    return map;
  }, [positionedNodes]);

  const activeModule = useMemo(() => {
    return (
      modules.find((m) => m.id === selectedId) ??
      filtered[0] ??
      modules[0] ??
      null
    );
  }, [modules, filtered, selectedId]);

  const svgHeight = useMemo(() => {
    const maxY = positionedNodes.reduce((acc, n) => Math.max(acc, n.y), 205);
    return Math.max(330, maxY + 125);
  }, [positionedNodes]);

  return (
    <div className="space-y-5 animate-enter">
      {/* Slim Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter modules..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 bg-card pl-9 text-sm"
            />
          </div>

          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "graph"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Network className="h-3.5 w-3.5" />
              Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "grid"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Grid
            </button>
          </div>
        </div>

        {canEdit && (
          <Button size="sm" className="h-9" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Module
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No modules found"
          description="Clear the filter or create a platform module."
        />
      ) : viewMode === "graph" ? (
        /* Clean Interactive SVG Node-Link Architecture Graph + Side Inspector */
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="overflow-hidden border-border bg-card shadow-2xs lg:col-span-8">
            <CardContent className="p-0">
              <div className="flex items-center justify-between border-b border-border/60 px-5 py-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Platform Architecture Graph</span>
                <span>Hover a node to inspect</span>
              </div>

              <div className="relative overflow-x-auto bg-muted/15 p-4">
                <div className="relative mx-auto min-w-[680px]" style={{ height: `${svgHeight}px` }}>
                  {/* Layer Headers */}
                  <div className="grid grid-cols-3 px-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <span>1 · Ingestion &amp; Core</span>
                    <span className="pl-6">2 · Automation &amp; AI</span>
                    <span className="pl-10">3 · QA &amp; Insights</span>
                  </div>

                  {/* Real SVG Bezier Edges */}
                  <svg
                    viewBox={`0 0 720 ${svgHeight}`}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <defs>
                      <marker
                        id="mod-arrow"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="5"
                        markerHeight="5"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" className="fill-border" />
                      </marker>
                      <marker
                        id="mod-arrow-active"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="5"
                        markerHeight="5"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" className="fill-foreground" />
                      </marker>
                    </defs>

                    {GRAPH_EDGES.map(([fromCode, toCode]) => {
                      const from = posByCode.get(fromCode);
                      const to = posByCode.get(toCode);
                      if (!from || !to) return null;

                      const x1 = from.x + 188;
                      const y1 = from.y + 44;
                      const x2 = to.x - 4;
                      const y2 = to.y + 44;
                      const cx = (x1 + x2) / 2;
                      const highlighted =
                        activeModule?.id === from.id || activeModule?.id === to.id;

                      return (
                        <path
                          key={`${fromCode}-${toCode}`}
                          d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                          fill="none"
                          strokeWidth={highlighted ? 2 : 1.3}
                          markerEnd={
                            highlighted ? "url(#mod-arrow-active)" : "url(#mod-arrow)"
                          }
                          className={cn(
                            "transition-colors duration-150",
                            highlighted ? "stroke-foreground/70" : "stroke-border"
                          )}
                        />
                      );
                    })}
                  </svg>

                  {/* Minimal Module Nodes */}
                  {positionedNodes.map(({ mod, x, y }) => {
                    const active = activeModule?.id === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onMouseEnter={() => setSelectedId(mod.id)}
                        onFocus={() => setSelectedId(mod.id)}
                        onClick={() => setSelectedId(mod.id)}
                        style={{ left: `${(x / 720) * 100}%`, top: `${y}px`, width: "26%" }}
                        className={cn(
                          "absolute flex flex-col justify-between rounded-xl border bg-card p-3.5 text-left transition-all duration-150",
                          active
                            ? "border-foreground/60 shadow-sm ring-1 ring-foreground/15"
                            : "border-border hover:border-foreground/35"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                            {mod.code}
                          </span>
                          <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                            <span
                              className={cn("h-2 w-2 rounded-full", statusDotClass(mod.status))}
                            />
                            {mod.progress}%
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-foreground">
                          {mod.name}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quiet Focused Node Inspector */}
          <Card className="border-border bg-card shadow-2xs lg:col-span-4">
            <CardContent className="flex h-full flex-col justify-between p-5">
              {activeModule && (
                <div className="space-y-4">
                  <div className="space-y-2 border-b border-border/60 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-muted-foreground">
                        {activeModule.code}
                        {activeModule.release ? ` · ${activeModule.release.code}` : ""}
                      </span>
                      <ModuleStatusBadge status={activeModule.status} />
                    </div>
                    <h3 className="text-base font-semibold tracking-tight text-foreground">
                      {activeModule.name}
                    </h3>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeModule.purpose}
                  </p>

                  {activeModule.submodules && activeModule.submodules.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        Capabilities ({activeModule.submodules.length})
                      </p>
                      <ul className="space-y-1 text-xs text-foreground/90">
                        {activeModule.submodules.slice(0, 6).map((sub) => (
                          <li key={sub.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{sub.name}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {sub.progress}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeModule.dependenciesNote && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">Connects to: </span>
                      {activeModule.dependenciesNote}
                    </p>
                  )}
                </div>
              )}

              {activeModule && (
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-border/60 pt-3.5">
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2.5 text-xs"
                      onClick={() =>
                        setEditingModule({
                          id: activeModule.id,
                          code: activeModule.code,
                          name: activeModule.name,
                          shortDescription: activeModule.shortDescription,
                          description: activeModule.description,
                          purpose: activeModule.purpose,
                          objectives: activeModule.objectives,
                          status: activeModule.status,
                          priority: activeModule.priority,
                          progress: activeModule.progress,
                          ownerId: activeModule.ownerId,
                          releaseId: activeModule.releaseId,
                        })
                      }
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                      Edit
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button size="sm" variant="outline" className="h-8 text-xs" asChild>
                    <Link href={`/modules/${activeModule.id}`}>
                      Open Module
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        /* Clean Minimal Grid View */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((mod) => (
            <Card key={mod.id} className="card-interactive border-border bg-card shadow-2xs">
              <CardContent className="flex h-full flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      {mod.code}
                      {mod.release ? ` · ${mod.release.code}` : ""}
                    </span>
                    <ModuleStatusBadge status={mod.status} />
                  </div>
                  <Link
                    href={`/modules/${mod.id}`}
                    className="block text-sm font-semibold text-foreground hover:underline"
                  >
                    {mod.name}
                  </Link>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {mod.shortDescription}
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-border/60 pt-3">
                  <div className="flex items-center gap-2.5">
                    <Progress value={mod.progress} className="h-1.5 flex-1" />
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {mod.progress}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{mod._count.submodules} submodules</span>
                    <Link
                      href={`/modules/${mod.id}`}
                      className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
                    >
                      Open
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ModuleFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        users={users}
        releases={releases}
      />

      {editingModule && (
        <ModuleFormDialog
          key={editingModule.id}
          open={Boolean(editingModule)}
          onOpenChange={(open) => {
            if (!open) setEditingModule(null);
          }}
          initialData={editingModule}
          users={users}
          releases={releases}
        />
      )}
    </div>
  );
}
