"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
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

// Logical build & lifecycle order:
// 1. Central Dashboard (MOD-E) -> 2. Scheduling & Delivery (MOD-A) ->
// 3. Repos & Releases (MOD-B) -> 4. Requirement-to-Ticket AI (MOD-C) ->
// 5. QA & Testing (MOD-D) -> 6. Reports & Insights (MOD-F)
const BUILD_ORDER: Record<string, number> = {
  "MOD-E": 1,
  "MOD-A": 2,
  "MOD-B": 3,
  "MOD-C": 4,
  "MOD-D": 5,
  "MOD-F": 6,
};

function statusDotClass(status: ModuleStatus) {
  if (status === "COMPLETED") return "bg-emerald-500";
  if (status === "IN_PROGRESS" || status === "IN_REVIEW") return "bg-sky-500";
  if (status === "ON_HOLD") return "bg-amber-500";
  return "bg-muted-foreground/40";
}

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

  const orderedModules = useMemo(() => {
    return [...modules].sort((a, b) => {
      const oa = BUILD_ORDER[a.code] ?? 99;
      const ob = BUILD_ORDER[b.code] ?? 99;
      if (oa !== ob) return oa - ob;
      return a.code.localeCompare(b.code);
    });
  }, [modules]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orderedModules;
    return orderedModules.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.shortDescription.toLowerCase().includes(q)
    );
  }, [orderedModules, search]);

  const [selectedId, setSelectedId] = useState<string | null>(
    orderedModules[0]?.id ?? null
  );

  const activeModule = useMemo(() => {
    return (
      filtered.find((m) => m.id === selectedId) ??
      filtered[0] ??
      orderedModules[0] ??
      null
    );
  }, [filtered, orderedModules, selectedId]);

  return (
    <div className="space-y-5 animate-enter">
      {/* Slim Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search modules..."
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
              Flow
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
        /* Simple Linear Step 1 -> Step 6 Flow + Clean Detail Panel Below */
        <div className="space-y-4">
          <Card className="border-border bg-card shadow-2xs">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  Platform Build &amp; Lifecycle Order
                </span>
                <span>Hover or click a step to see what it does</span>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="flex min-w-max items-center gap-2">
                  {filtered.map((mod, idx) => {
                    const active = activeModule?.id === mod.id;
                    return (
                      <div key={mod.id} className="flex items-center gap-2">
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedId(mod.id)}
                          onFocus={() => setSelectedId(mod.id)}
                          onClick={() => setSelectedId(mod.id)}
                          className={cn(
                            "flex w-44 shrink-0 flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-150",
                            active
                              ? "border-foreground bg-foreground text-background shadow-sm"
                              : "border-border bg-background hover:border-foreground/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "font-mono text-[11px] font-semibold",
                                active ? "text-background/80" : "text-muted-foreground"
                              )}
                            >
                              Step {idx + 1}
                            </span>
                            <span className="flex items-center gap-1.5 font-mono text-[11px]">
                              <span
                                className={cn(
                                  "h-2 w-2 rounded-full",
                                  statusDotClass(mod.status)
                                )}
                              />
                              {mod.progress}%
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">
                            {mod.name}
                          </p>
                        </button>

                        {idx < filtered.length - 1 && (
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Clean, Straightforward Detail Card */}
          {activeModule && (
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="grid gap-6 p-6 md:grid-cols-12">
                <div className="space-y-3 md:col-span-7">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs font-medium">
                      {activeModule.code}
                    </span>
                    {activeModule.release && (
                      <span className="rounded border border-border/60 px-2 py-0.5 font-mono text-xs text-muted-foreground">
                        {activeModule.release.code}
                      </span>
                    )}
                    <ModuleStatusBadge status={activeModule.status} />
                  </div>

                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {activeModule.name}
                  </h3>

                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {activeModule.purpose}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <Button size="sm" variant="outline" className="h-8 text-xs" asChild>
                      <Link href={`/modules/${activeModule.id}`}>
                        Open Module Workspace
                        <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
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
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-border/60 pt-4 md:col-span-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    What&apos;s Inside ({activeModule.submodules?.length ?? activeModule._count.submodules})
                  </p>
                  {activeModule.submodules && activeModule.submodules.length > 0 ? (
                    <ul className="space-y-2 text-xs">
                      {activeModule.submodules.map((sub) => (
                        <li key={sub.id} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 truncate text-foreground">
                            {sub.status === "COMPLETED" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            )}
                            <span className="truncate">{sub.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {sub.progress}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Open the module workspace to add capabilities.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* Clean Grid View */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((mod, idx) => (
            <Card key={mod.id} className="card-interactive border-border bg-card shadow-2xs">
              <CardContent className="flex h-full flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-muted-foreground">
                      Step {idx + 1} · {mod.code}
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
                    <span>{mod._count.submodules} capabilities</span>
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
