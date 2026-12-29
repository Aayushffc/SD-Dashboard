"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileArchive,
  Loader2,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { QaTestRunItem } from "@/lib/services/qa";

interface CiRunResultsPanelProps {
  run: QaTestRunItem;
  canSync?: boolean;
  canCreateIssue?: boolean;
  syncing?: boolean;
  creatingIssueForId?: string | null;
  onSync?: () => void;
  onClose?: () => void;
  onCreateIssue?: (resultId: string, target: "AZURE_DEVOPS" | "GITHUB") => void;
}

function StepIcon({ status, conclusion }: { status: string; conclusion: string | null }) {
  if (status !== "completed") {
    return <Clock className="h-3 w-3 shrink-0 text-status-warning" />;
  }
  if (conclusion === "success") {
    return <CheckCircle2 className="h-3 w-3 shrink-0 text-status-success" />;
  }
  if (conclusion === "skipped") {
    return <Clock className="h-3 w-3 shrink-0 text-muted-foreground" />;
  }
  return <XCircle className="h-3 w-3 shrink-0 text-destructive" />;
}

export function CiRunResultsPanel({
  run,
  canSync = false,
  canCreateIssue = false,
  syncing = false,
  creatingIssueForId = null,
  onSync,
  onClose,
  onCreateIssue,
}: CiRunResultsPanelProps) {
  const [filter, setFilter] = useState<"ALL" | "FAILED" | "PASSED" | "SKIPPED">("ALL");
  const jobs = useMemo(() => (Array.isArray(run.jobsJson) ? run.jobsJson : []), [run.jobsJson]);
  const artifacts = useMemo(
    () => (Array.isArray(run.artifactsJson) ? run.artifactsJson : []),
    [run.artifactsJson],
  );

  const filteredResults = useMemo(() => {
    if (filter === "ALL") return run.results;
    return run.results.filter((r) => r.status === filter);
  }, [run.results, filter]);

  return (
    <div className="space-y-4 rounded-[10px] border border-border bg-card p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{run.name}</span>
            <Badge variant="outline" className="text-[10px]">
              Workflow: {run.executionStatus ?? run.status}
            </Badge>
            {run.totalCount > 0 && (
              <Badge
                variant="outline"
                className={
                  run.failedCount > 0
                    ? "border-destructive/40 bg-destructive/10 text-[10px] text-destructive"
                    : "border-status-success/40 bg-status-success/10 text-[10px] text-status-success"
                }
              >
                {run.passedCount} passed · {run.failedCount} failed
                {run.skippedCount > 0 ? ` · ${run.skippedCount} skipped` : ""}
              </Badge>
            )}
            {run.durationMs != null && (
              <span className="font-mono text-[10px] text-muted-foreground">
                {Math.round(run.durationMs / 1000)}s
              </span>
            )}
          </div>
          {run.reportProcessingStatus && (
            <p className="text-[11px] text-muted-foreground">
              Reports: {run.reportProcessingStatus.replaceAll("_", " ")}
              {run.branch ? ` · branch ${run.branch}` : ""}
              {run.commitSha ? ` · ${run.commitSha.slice(0, 7)}` : ""}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {run.githubRunUrl && (
            <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" asChild>
              <a href={run.githubRunUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-1 h-3 w-3" />
                GitHub
              </a>
            </Button>
          )}
          {canSync && onSync && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-[11px]"
              disabled={syncing}
              onClick={onSync}
            >
              {syncing ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="mr-1 h-3 w-3" />
              )}
              Sync Results
            </Button>
          )}
          {onClose && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0 text-muted-foreground"
              onClick={onClose}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Jobs & Steps */}
      {jobs.length > 0 && (
        <div className="space-y-2">
          <p className="font-semibold text-foreground">Jobs &amp; Steps ({jobs.length})</p>
          <div className="grid gap-2.5 md:grid-cols-2">
            {jobs.map((job) => (
              <div key={job.id} className="space-y-1.5 rounded-md border border-border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <StepIcon status={job.status} conclusion={job.conclusion} />
                    <span className="truncate font-medium text-foreground">{job.name}</span>
                  </div>
                  <a
                    href={job.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-[10px] text-brand-text hover:underline"
                  >
                    Logs ↗
                  </a>
                </div>
                {job.steps.length > 0 && (
                  <div className="space-y-1 border-t border-border/60 pt-1.5">
                    {job.steps.map((step) => (
                      <div key={step.number} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <StepIcon status={step.status} conclusion={step.conclusion} />
                        <span className="truncate">{step.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Artifacts */}
      {artifacts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
            <FileArchive className="h-3.5 w-3.5" />
            Artifacts:
          </span>
          {artifacts.map((art) => (
            <Badge key={art.id} variant="outline" className="font-mono text-[10px]">
              {art.name} · {art.status}
              {art.parsedTests > 0 ? ` (${art.parsedTests} tests)` : ""}
            </Badge>
          ))}
        </div>
      )}

      {/* Individual Test Results */}
      {run.results.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-foreground">
              Test Results ({run.results.length})
            </p>
            <div className="flex items-center gap-1">
              {(["ALL", "FAILED", "PASSED", "SKIPPED"] as const).map((tab) => (
                <Button
                  key={tab}
                  type="button"
                  size="sm"
                  variant={filter === tab ? "default" : "outline"}
                  className="h-6 px-2 text-[10px]"
                  onClick={() => setFilter(tab)}
                >
                  {tab}
                </Button>
              ))}
            </div>
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {filteredResults.map((r) => (
              <div key={r.id} className="space-y-1.5 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={
                          r.status === "PASSED"
                            ? "border-status-success/40 bg-status-success/10 text-[10px] text-status-success"
                            : r.status === "FAILED" || r.status === "BLOCKED"
                              ? "border-destructive/40 bg-destructive/10 text-[10px] text-destructive"
                              : "text-[10px] text-muted-foreground"
                        }
                      >
                        {r.status}
                      </Badge>
                      <span className="font-medium text-foreground">
                        {r.testTitle || "Test case"}
                      </span>
                    </div>
                    {(r.suiteName || r.testFilePath) && (
                      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                        {r.suiteName ? `${r.suiteName} · ` : ""}
                        {r.testFilePath ?? ""}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.durationMs != null && (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {r.durationMs}ms
                      </span>
                    )}
                    {r.externalIssueUrl && r.externalIssueLabel ? (
                      <a
                        href={r.externalIssueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-brand-text hover:underline"
                      >
                        {r.externalIssueLabel} ↗
                      </a>
                    ) : (
                      r.status === "FAILED" &&
                      canCreateIssue &&
                      onCreateIssue && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            disabled={creatingIssueForId === r.id}
                            onClick={() => onCreateIssue(r.id, "GITHUB")}
                          >
                            {creatingIssueForId === r.id ? (
                              <Loader2 className="mr-1 h-2.5 w-2.5 animate-spin" />
                            ) : null}
                            GitHub Issue
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            disabled={creatingIssueForId === r.id}
                            onClick={() => onCreateIssue(r.id, "AZURE_DEVOPS")}
                          >
                            Azure Bug
                          </Button>
                        </>
                      )
                    )}
                  </div>
                </div>

                {r.errorMessage && (
                  <p className="rounded bg-destructive/10 px-2 py-1 font-mono text-[11px] text-destructive">
                    {r.errorMessage}
                  </p>
                )}
                {r.aiFailureAnalysis && (
                  <p className="rounded bg-muted/40 px-2 py-1 text-[11px] text-foreground">
                    <strong>AI Root Cause:</strong> {r.aiFailureAnalysis}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {run.logsSummary && (
            <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] text-foreground">
              {run.logsSummary}
            </pre>
          )}
          {run.reportProcessingStatus === "NO_ARTIFACTS" && (
            <p className="text-[11px] text-muted-foreground">
              Tip: Upload JUnit XML (e.g. <code className="font-mono">--reporter=junit</code>) or Jest/Vitest/Playwright JSON reports as a GitHub Actions artifact to inspect individual test case pass/fail timings here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
