import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  GitBranch,
  Kanban,
  PlayCircle,
  Plus,
  Rocket,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { getDashboardData } from "@/lib/services/dashboard";
import { requireAuthSession } from "@/lib/session";
import { formatRelativeTime } from "@/lib/constants";

function RunStatusDot({ status, conclusion }: { status: string; conclusion: string | null }) {
  if (status !== "completed") {
    return <Clock className="h-4 w-4 text-amber-500" />;
  }
  if (conclusion === "success") {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  }
  return <XCircle className="h-4 w-4 text-red-500" />;
}

async function DashboardContent() {
  await requireAuthSession();

  let data: Awaited<ReturnType<typeof getDashboardData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getDashboardData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  if (!data) {
    return (
      <div className="space-y-8">
        <PageHeader title="Overview" description="Operational summary across projects and integrations." />
        <DbSetupNotice errorMessage={dbError} />
      </div>
    );
  }

  const kpis = [
    { label: "Projects", value: data.stats.projectsCount, href: "/projects", icon: FolderKanban },
    { label: "GitHub Repos", value: data.stats.repoCount, href: "/github", icon: GitBranch },
    { label: "Actions Runs", value: data.stats.runsCount, href: "/github", icon: PlayCircle },
    { label: "Azure Work Items", value: data.stats.workItemCount, href: "/azure-devops", icon: Kanban },
  ];

  return (
    <div className="space-y-8 animate-enter">
      <PageHeader
        title="Overview"
        description="Projects, connected repositories, GitHub Actions, and Azure DevOps status."
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/github">
                <GitBranch className="mr-1.5 h-3.5 w-3.5" />
                Connect Repo
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/projects">
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                New Project
              </Link>
            </Button>
          </div>
        }
      />

      {/* Focused 4-KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} href={item.href}>
              <Card className="card-interactive border-border bg-card shadow-2xs hover:border-foreground/25">
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                    <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">
                      {item.value}
                    </p>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/80 bg-muted/40 text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Main 2-Column Operational Workspace */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Projects & Integrations */}
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-border/60 pb-3.5">
            <CardTitle className="text-base font-semibold">Projects</CardTitle>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Manage
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.projects.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={FolderKanban}
                  title="No projects yet"
                  description="Create a project to link GitHub repositories and Azure DevOps."
                  action={
                    <Button size="sm" asChild>
                      <Link href="/projects">Create Project</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.projects.map((proj) => (
                  <li
                    key={proj.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-muted/25"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {proj.code}
                        </span>
                        <Link
                          href="/projects"
                          className="truncate text-sm font-medium text-foreground hover:underline"
                        >
                          {proj.name}
                        </Link>
                      </div>
                      {proj.techStack && (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {proj.techStack}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded border border-border/70 bg-background px-2 py-0.5 tabular-nums">
                        {proj._count.repositories} repos
                      </span>
                      <span className="rounded border border-border/70 bg-background px-2 py-0.5 tabular-nums">
                        {proj._count.azureWorkItems} Azure items
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent GitHub Actions Runs */}
        <Card className="border-border bg-card shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-border/60 pb-3.5">
            <CardTitle className="text-base font-semibold">Recent GitHub Actions</CardTitle>
            <Link
              href="/github"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              View all
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {data.workflowRuns.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={GitBranch}
                  title="No workflow runs synced"
                  description="Connect a GitHub repository to import its README and Actions runs."
                  action={
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/github">Connect GitHub Repo</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.workflowRuns.map((run) => (
                  <li
                    key={run.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/25"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <RunStatusDot status={run.status} conclusion={run.conclusion} />
                      <div className="min-w-0">
                        <a
                          href={run.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-sm font-medium text-foreground hover:underline"
                        >
                          {run.name}
                        </a>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {run.repository.fullName}
                          {run.branch ? ` · ${run.branch}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatRelativeTime(run.startedAt ?? run.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Releases Strip */}
      <Card className="border-border bg-card shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border/60 pb-3.5">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Rocket className="h-4 w-4 text-muted-foreground" />
            Recent Releases &amp; Notes
          </CardTitle>
          <Link
            href="/releases"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Release Center
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {!data.recentProjectReleases || data.recentProjectReleases.length === 0 ? (
            <div className="flex items-center justify-between px-5 py-4 text-xs text-muted-foreground">
              <span>No project releases published yet.</span>
              <Button size="sm" variant="outline" asChild>
                <Link href="/releases">Create Release</Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {data.recentProjectReleases.map((rel) => (
                <li
                  key={rel.id}
                  className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-muted/25"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/releases/${rel.id}`}
                      className="truncate text-sm font-medium text-foreground hover:underline"
                    >
                      {rel.project.code} {rel.version} — {rel.name}
                    </Link>
                    <p className="text-[11px] text-muted-foreground">
                      {rel.environment} · Deploy: {rel.deploymentStatus.replace(/_/g, " ")} · QA:{" "}
                      {rel.qaSignOffStatus.replace(/_/g, " ")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                    {rel.status.replace(/_/g, " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Compact Platform Release Strip */}
      <Card className="border-border bg-card shadow-2xs">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active Platform Release
            </p>
            <p className="text-sm font-semibold text-foreground">
              {data.activeRelease?.name ?? "Roadmap"}
            </p>
          </div>
          <div className="flex flex-1 items-center gap-3 sm:max-w-xs">
            <Progress value={data.roadmapProgress} className="h-2" />
            <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
              {data.completedMilestones}/{data.totalMilestones} milestones
            </span>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link href="/modules?tab=roadmap">Modules &amp; Roadmap</Link>
          </Button>
        </CardContent>
      </Card>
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
