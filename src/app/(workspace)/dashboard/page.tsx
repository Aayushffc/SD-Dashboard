import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  GitBranch,
  Plus,
  Rocket,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { MetricStrip } from "@/components/shared/metric-strip";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { getDashboardData } from "@/lib/services/dashboard";
import { requireAuthSession } from "@/lib/session";
import { formatRelativeTime } from "@/lib/constants";

function RunStatusIcon({ status, conclusion }: { status: string; conclusion: string | null }) {
  if (status !== "completed") {
    return <Clock className="h-3.5 w-3.5 shrink-0 text-status-warning" />;
  }
  if (conclusion === "success") {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-success" />;
  }
  return <XCircle className="h-3.5 w-3.5 shrink-0 text-status-error" />;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function padMetric(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function releaseStatusDot(status: string): string {
  if (status === "PUBLISHED" || status === "APPROVED") return "bg-status-success";
  if (status === "UNDER_REVIEW" || status === "NOTES_GENERATED") return "bg-status-warning";
  return "bg-muted-foreground/50";
}

async function DashboardContent() {
  const session = await requireAuthSession();
  const firstName = session.name.split(" ")[0] || session.name;

  let data: Awaited<ReturnType<typeof getDashboardData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getDashboardData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  if (!data) {
    return (
      <div className="space-y-8 animate-enter">
        <PageHeader
          title={`${getGreeting()}, ${firstName}`}
          description="Here's what's happening across your engineering workspace."
        />
        <DbSetupNotice errorMessage={dbError} />
      </div>
    );
  }

  const recentReleases = data.recentProjectReleases ?? [];

  return (
    <div className="space-y-8 animate-enter">
      <PageHeader
        title={`${getGreeting()}, ${firstName}`}
        description="Here's what's happening across your engineering workspace."
        actions={
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
              Systems operational
            </span>
            <Button size="sm" asChild>
              <Link href="/projects">
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Project
              </Link>
            </Button>
          </div>
        }
      />

      <MetricStrip
        items={[
          {
            label: "Projects",
            value: padMetric(data.stats.projectsCount),
            hint: "Workspaces",
          },
          {
            label: "Repositories",
            value: padMetric(data.stats.repoCount),
            hint: "GitHub connected",
          },
          {
            label: "Workflow Runs",
            value: padMetric(data.stats.runsCount),
            hint: "GitHub Actions",
          },
          {
            label: "Work Items",
            value: padMetric(data.stats.workItemCount),
            hint: "Azure Boards",
          },
        ]}
      />

      {/* Asymmetric Command Center Layout */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Column: Projects + Recent Releases */}
        <div className="space-y-8 lg:col-span-7">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Projects
              </h2>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-brand-text"
              >
                View all projects
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {data.projects.length === 0 ? (
              <EmptySection
                icon={FolderKanban}
                title="No projects yet"
                description="Create a project to link GitHub repositories, Azure Boards, and release channels."
                action={
                  <Button size="sm" asChild>
                    <Link href="/projects">Create Project</Link>
                  </Button>
                }
              />
            ) : (
              <HairlineList>
                {data.projects.map((proj) => (
                  <Link
                    key={proj.id}
                    href={`/projects/${proj.id}`}
                    className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted/35"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-foreground transition-colors group-hover:text-brand-text">
                          {proj.name}
                        </span>
                        <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                          {proj.code}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {proj.techStack || "No tech stack specified"}
                        {proj.azureConnection
                          ? ` · Azure: ${proj.azureConnection.azureProject}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-status-success">
                        <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
                        Active
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {proj._count.repositories} repos
                      </span>
                      <span className="hidden font-mono text-[11px] tabular-nums sm:inline">
                        {proj._count.azureWorkItems} items
                      </span>
                    </div>
                  </Link>
                ))}
              </HairlineList>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Recent Releases
              </h2>
              <Link
                href="/releases"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-brand-text"
              >
                Release management
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {recentReleases.length === 0 ? (
              <EmptySection
                icon={Rocket}
                title="No project releases yet"
                description="Generate and publish release notes from merged pull requests or branches."
                action={
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/releases">Open Release Management</Link>
                  </Button>
                }
              />
            ) : (
              <HairlineList>
                {recentReleases.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/releases/${rel.id}`}
                    className="group flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted/35"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-foreground">
                          {rel.project.code} {rel.version}
                        </span>
                        <span className="truncate text-[13.5px] font-medium text-foreground transition-colors group-hover:text-brand-text">
                          {rel.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {rel.environment} · QA{" "}
                        {rel.qaSignOffStatus.replace(/_/g, " ").toLowerCase()}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <span className={`h-1.5 w-1.5 rounded-full ${releaseStatusDot(rel.status)}`} />
                      {rel.status.replace(/_/g, " ")}
                    </span>
                  </Link>
                ))}
              </HairlineList>
            )}
          </section>
        </div>

        {/* Right Column: Workflow Activity Timeline + Platform Roadmap */}
        <div className="space-y-8 lg:col-span-5">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Workflow Activity
              </h2>
              <Link
                href="/github"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-brand-text"
              >
                View all
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {data.workflowRuns.length === 0 ? (
              <EmptySection
                icon={GitBranch}
                title="No workflow runs synced"
                description="Connect a GitHub repository inside a project to track CI runs."
              />
            ) : (
              <div className="divide-y divide-border/70 border-y border-border/70">
                {data.workflowRuns.map((run) => (
                  <a
                    key={run.id}
                    href={run.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-1 py-3 transition-colors hover:bg-muted/30"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <RunStatusIcon status={run.status} conclusion={run.conclusion} />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-foreground">
                          {run.name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {run.repository.fullName}
                          {run.branch ? ` · ${run.branch}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatRelativeTime(run.startedAt ?? run.createdAt)}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                Platform Roadmap
              </h2>
              <Link
                href="/modules?tab=roadmap"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-brand-text"
              >
                Open roadmap
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-foreground">
                  {data.activeRelease?.name ?? "Active Release"}
                </span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {data.completedMilestones}/{data.totalMilestones} milestones
                </span>
              </div>
              <Progress value={data.roadmapProgress} className="h-1.5" />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{data.stats.docCount} synced documents</span>
                <span className="font-medium text-foreground tabular-nums">
                  {data.roadmapProgress}%
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
