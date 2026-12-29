"use client";

import { ChevronRight, FolderKanban, GitBranch } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ScopeProjectOption {
  id: string;
  code: string;
  name: string;
}

export interface ScopeRepositoryOption {
  id: string;
  fullName: string;
}

interface WorkspaceScopeBarProps {
  projects: ScopeProjectOption[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  includeAllProjects?: boolean;
  repositories?: ScopeRepositoryOption[];
  selectedRepoId?: string;
  onSelectRepo?: (repoId: string) => void;
  actions?: React.ReactNode;
}

/**
 * Shared borderless inline Project -> Repository context selector bar
 * used across QA, Release Management, and scoped engineering workspaces.
 */
export function WorkspaceScopeBar({
  projects,
  selectedProjectId,
  onSelectProject,
  includeAllProjects = false,
  repositories,
  selectedRepoId,
  onSelectRepo,
  actions,
}: WorkspaceScopeBarProps) {
  const showRepos = Boolean(repositories && onSelectRepo);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <FolderKanban className="h-3.5 w-3.5 text-muted-foreground" />
          <Select value={selectedProjectId} onValueChange={onSelectProject}>
            <SelectTrigger className="h-8 w-52 min-w-0 bg-card text-xs font-medium [&>span]:truncate">
              <SelectValue placeholder="Select project" />
            </SelectTrigger>
            <SelectContent>
              {includeAllProjects && <SelectItem value="ALL">All Projects</SelectItem>}
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {showRepos && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
            <div className="flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
              <Select
                value={selectedRepoId || "NONE"}
                onValueChange={(v) => v !== "NONE" && onSelectRepo?.(v)}
                disabled={!repositories || repositories.length === 0}
              >
                <SelectTrigger className="h-8 w-60 min-w-0 bg-card font-mono text-xs [&>span]:truncate">
                  <SelectValue placeholder="No repository linked" />
                </SelectTrigger>
                <SelectContent>
                  {!repositories || repositories.length === 0 ? (
                    <SelectItem value="NONE">No repositories linked</SelectItem>
                  ) : (
                    repositories.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.fullName}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
