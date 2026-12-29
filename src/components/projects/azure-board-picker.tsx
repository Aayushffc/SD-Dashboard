"use client";

import { CheckCircle2, KeyRound, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AzureOAuthStatus, DiscoveredAzureProject } from "@/lib/services/operations";

export type AzureBoardAuthSource = "oauth" | "env-pat";

interface AzureBoardPickerProps {
  azureOAuth?: AzureOAuthStatus | null;
  hasEnvPat: boolean;
  authSource: AzureBoardAuthSource;
  onAuthSourceChange: (source: AzureBoardAuthSource) => void;
  onConnectOAuth: () => void;
  isOAuthPending?: boolean;
  availableOrgs: string[];
  organization: string;
  onOrganizationChange: (org: string) => void;
  projects: DiscoveredAzureProject[];
  selectedProject: string;
  onSelectedProjectChange: (projectName: string) => void;
  discovering: boolean;
  discoverError?: string | null;
  onRefreshProjects: () => void;
}

export function AzureBoardPicker({
  azureOAuth,
  hasEnvPat,
  authSource,
  onAuthSourceChange,
  onConnectOAuth,
  isOAuthPending = false,
  availableOrgs,
  organization,
  onOrganizationChange,
  projects,
  selectedProject,
  onSelectedProjectChange,
  discovering,
  discoverError,
  onRefreshProjects,
}: AzureBoardPickerProps) {
  const oauthConnected = Boolean(azureOAuth?.connected);
  const oauthConfigured = Boolean(azureOAuth?.oauthConfigured);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label className="text-xs font-medium">Authentication Source</Label>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Option 1: Azure OAuth (connect or select directly in one card) */}
          <div
            role="button"
            tabIndex={(!oauthConnected && !oauthConfigured) || isOAuthPending ? -1 : 0}
            aria-disabled={(!oauthConnected && !oauthConfigured) || isOAuthPending}
            onClick={() => {
              if (isOAuthPending) return;
              if (oauthConnected) {
                onAuthSourceChange("oauth");
              } else if (oauthConfigured) {
                onConnectOAuth();
              }
            }}
            onKeyDown={(e) => {
              if (isOAuthPending) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (oauthConnected) {
                  onAuthSourceChange("oauth");
                } else if (oauthConfigured) {
                  onConnectOAuth();
                }
              }
            }}
            className={`relative flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border p-3 text-left transition-all ${
              !oauthConnected && !oauthConfigured
                ? "cursor-not-allowed border-border/60 bg-muted/20 opacity-60"
                : oauthConnected && authSource === "oauth"
                  ? "cursor-pointer border-primary bg-primary/5 ring-1 ring-primary"
                  : "cursor-pointer border-border bg-card hover:bg-muted/30"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                  oauthConnected && authSource === "oauth"
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground"
                }`}
              >
                {isOAuthPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  Azure OAuth
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {isOAuthPending
                    ? "Opening Microsoft sign-in..."
                    : oauthConnected
                      ? azureOAuth?.azureUsername ?? "Microsoft connected"
                      : oauthConfigured
                        ? "Microsoft account"
                        : "Not configured"}
                </p>
              </div>
            </div>

            {oauthConnected ? (
              <div className="flex shrink-0 items-center gap-1.5">
                {oauthConfigured && (
                  <button
                    type="button"
                    disabled={isOAuthPending}
                    onClick={(e) => {
                      e.stopPropagation();
                      onConnectOAuth();
                    }}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    Switch
                  </button>
                )}
                {authSource === "oauth" && (
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                )}
              </div>
            ) : oauthConfigured ? (
              <Badge
                variant="outline"
                className="shrink-0 border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
              >
                {isOAuthPending ? "..." : "Connect"}
              </Badge>
            ) : null}
          </div>

          {/* Option 2: Workspace App PAT (.env) */}
          <button
            type="button"
            disabled={!hasEnvPat}
            onClick={() => onAuthSourceChange("env-pat")}
            className={`relative flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border p-3 text-left transition-all ${
              !hasEnvPat
                ? "cursor-not-allowed border-border/60 bg-muted/20 opacity-60"
                : authSource === "env-pat"
                  ? "cursor-pointer border-primary bg-primary/5 ring-1 ring-primary"
                  : "cursor-pointer border-border bg-card hover:bg-muted/30"
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                  hasEnvPat && authSource === "env-pat"
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-foreground">App PAT</p>
                  <Badge variant="secondary" className="h-4 shrink-0 px-1.5 font-mono text-[10px]">
                    .env
                  </Badge>
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {hasEnvPat ? "Shared workspace token" : "Not configured"}
                </p>
              </div>
            </div>

            {hasEnvPat && authSource === "env-pat" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            )}
          </button>
        </div>
      </div>

      {/* Organization */}
      {availableOrgs.length > 1 ? (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium">Organization</Label>
          <Select value={organization} onValueChange={onOrganizationChange}>
            <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
              <SelectValue placeholder="Choose Azure organization" />
            </SelectTrigger>
            <SelectContent>
              {availableOrgs.map((org) => (
                <SelectItem key={org} value={org}>
                  {org}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : availableOrgs.length === 1 ? (
        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs">
          <span className="text-muted-foreground">Organization</span>
          <span className="font-mono font-medium text-foreground">
            {organization || availableOrgs[0]}
          </span>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
          No Azure DevOps organization found. Connect Azure OAuth or configure{" "}
          <code className="font-mono">AZURE_DEVOPS_ORG</code> on the backend.
        </p>
      )}

      {/* Azure Project Dropdown */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-medium">Azure Project</Label>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
            disabled={discovering || !organization.trim()}
            onClick={onRefreshProjects}
          >
            {discovering ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="mr-1 h-3 w-3" />
            )}
            Refresh
          </Button>
        </div>
        <Select
          value={selectedProject}
          onValueChange={onSelectedProjectChange}
          disabled={discovering || projects.length === 0}
        >
          <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
            <SelectValue
              placeholder={
                discovering
                  ? "Scanning Azure projects..."
                  : projects.length === 0
                    ? "No projects loaded"
                    : "Select an Azure project"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.name}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {discoverError && (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            {discoverError}
          </p>
        )}
      </div>
    </div>
  );
}
