"use client";

import { useMemo, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AccessibleGitHubRepo } from "@/lib/actions/operations";
import type { GitHubConnectedAccount } from "@/lib/services/operations";

export function GitHubRepoBrowser({
  accounts = [],
  selectedAccountId,
  onAccountChange,
  repos,
  existingRepoNames,
  loading,
  onLoad,
  onPick,
  actionLabel = "Connect",
  disabled = false,
  emptyExistingMessage = "All accessible repositories are already connected.",
}: {
  accounts?: GitHubConnectedAccount[];
  selectedAccountId: string;
  onAccountChange: (accountId: string) => void;
  repos: AccessibleGitHubRepo[];
  existingRepoNames: Set<string>;
  loading: boolean;
  onLoad: (accountId?: string) => void;
  onPick: (repo: AccessibleGitHubRepo) => void;
  actionLabel?: string;
  disabled?: boolean;
  emptyExistingMessage?: string;
}) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRepos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return repos.filter((r) => {
      if (existingRepoNames.has(r.fullName.toLowerCase())) return false;
      if (selectedAccountId !== "ALL") {
        const ids = r.accountIds ?? (r.accountId ? [r.accountId] : []);
        if (ids.length > 0 && !ids.includes(selectedAccountId)) return false;
      }
      if (q) {
        const hay = `${r.fullName} ${r.description ?? ""} ${r.accountUsername ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [repos, existingRepoNames, selectedAccountId, searchQuery]);

  const allAlreadyConnected =
    repos.length > 0 &&
    repos.every((r) => existingRepoNames.has(r.fullName.toLowerCase()));

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {accounts.length > 1 && (
          <div className="min-w-[165px] flex-1 sm:max-w-[240px]">
            <Select
              value={selectedAccountId}
              onValueChange={(nextId) => {
                onAccountChange(nextId);
                onLoad(nextId === "ALL" ? undefined : nextId);
              }}
            >
              <SelectTrigger className="h-8 w-full min-w-0 text-xs [&>span]:truncate">
                <SelectValue placeholder="All GitHub accounts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All accounts ({accounts.length})</SelectItem>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    @{acc.username} ({acc.kind.toUpperCase()})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => onLoad(selectedAccountId === "ALL" ? undefined : selectedAccountId)}
          className="h-8 shrink-0 text-xs"
        >
          {loading ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          )}
          {repos.length > 0 ? "Refresh Repositories" : "Browse Accessible Repositories"}
        </Button>
      </div>

      {repos.length > 0 && (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search repositories by owner or name..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          {allAlreadyConnected ? (
            <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
              {emptyExistingMessage}
            </p>
          ) : filteredRepos.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
              No repositories match your current filter.
            </p>
          ) : (
            <div className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
              {filteredRepos.map((r) => (
                <div
                  key={`${r.accountId ?? "gh"}-${r.id}`}
                  className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block truncate font-mono font-medium text-foreground">
                      {r.fullName}
                    </span>
                    <span className="block truncate text-[10.5px] text-muted-foreground">
                      {r.accountUsername ? `@${r.accountUsername} · ` : ""}
                      {r.defaultBranch}
                      {r.isPrivate ? " · private" : " · public"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2.5 text-xs"
                    disabled={disabled}
                    onClick={() => onPick(r)}
                  >
                    {actionLabel}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
