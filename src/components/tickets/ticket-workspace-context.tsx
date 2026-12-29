"use client";

import { Check, GitBranch } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  AiWorkspaceAzureOption,
  AiWorkspaceProject,
  AiWorkspaceRepoOption,
} from "@/lib/services/operations";
import { cn } from "@/lib/utils";

interface TicketWorkspaceContextProps {
  projects: AiWorkspaceProject[];
  selectedProjectId: string;
  onProjectChange: (projectId: string) => void;
  azureConnections: AiWorkspaceAzureOption[];
  selectedAzureId: string;
  onAzureChange: (azureId: string) => void;
  showRepositories?: boolean;
  repositories?: AiWorkspaceRepoOption[];
  selectedRepoIds?: string[];
  onToggleRepo?: (repoId: string) => void;
  onClearRepos?: () => void;
}

export function TicketWorkspaceContext({
  projects,
  selectedProjectId,
  onProjectChange,
  azureConnections,
  selectedAzureId,
  onAzureChange,
  showRepositories = false,
  repositories = [],
  selectedRepoIds = [],
  onToggleRepo,
  onClearRepos,
}: TicketWorkspaceContextProps) {
  const projectAzureBoards = azureConnections.filter(
    (a) => a.projectId === selectedProjectId,
  );
  const projectRepositories = repositories.filter(
    (r) => r.projectId === selectedProjectId,
  );

  return (
    <>
      <div className="space-y-3 border-b border-border/70 pb-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Workspace Context
        </h3>

        {projects.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
            No Hub Projects found. Create a project first before generating tickets.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Project</Label>
              <Select value={selectedProjectId} onValueChange={onProjectChange}>
                <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                  <SelectValue placeholder="Select a project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Azure DevOps Board</Label>
              {projectAzureBoards.length === 0 ? (
                <div className="flex h-9 items-center rounded-md border border-dashed border-border bg-muted/20 px-3 text-xs text-muted-foreground">
                  No Azure Board connected to this project
                </div>
              ) : (
                <Select value={selectedAzureId} onValueChange={onAzureChange}>
                  <SelectTrigger className="h-9 w-full min-w-0 bg-card text-xs">
                    <SelectValue placeholder="Connected Azure Board" />
                  </SelectTrigger>
                  <SelectContent>
                    {projectAzureBoards.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.azureProject} ({a.organization})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        )}
      </div>

      {showRepositories && (
        <div className="space-y-2.5 border-b border-border/70 pb-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Repositories
            </h3>
            {selectedRepoIds.length > 0 && onClearRepos && (
              <button
                type="button"
                onClick={onClearRepos}
                className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>

          {!selectedProjectId ? (
            <p className="text-xs text-muted-foreground">Select a project to view its repositories.</p>
          ) : projectRepositories.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No repositories linked to this project.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {projectRepositories.map((repo) => {
                const selected = selectedRepoIds.includes(repo.id);
                return (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => onToggleRepo?.(repo.id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors",
                      selected
                        ? "border-brand/40 bg-brand-subtle font-medium text-brand-text"
                        : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                    )}
                  >
                    {selected ? (
                      <Check className="h-3 w-3 shrink-0" />
                    ) : (
                      <GitBranch className="h-3 w-3 shrink-0" />
                    )}
                    <span className="font-mono text-[11px]">{repo.fullName}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
