import { Suspense } from "react";
import Link from "next/link";
import { BookOpen, FolderKanban, GitBranch, Kanban, Settings, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { getAiWorkspaceContextData } from "@/lib/services/documentation";
import { requireAuthSession } from "@/lib/session";

async function AiContent() {
  await requireAuthSession();

  let data: Awaited<ReturnType<typeof getAiWorkspaceContextData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getAiWorkspaceContextData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8 animate-enter">
      <PageHeader
        title="AI Workspace"
        description="Project-aware requirement analysis and intelligence grounded in your repositories, docs, and Azure Boards."
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link href="/settings">
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              Provider Status
            </Link>
          </Button>
        }
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <div className="space-y-6">
          {/* Context Readiness */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Projects Indexed</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{data.projects.length}</p>
                </div>
                <FolderKanban className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Repo READMEs</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{data.reposWithReadme}</p>
                </div>
                <GitBranch className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Documents</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{data.docsCount}</p>
                </div>
                <BookOpen className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
            <Card className="border-border bg-card shadow-2xs">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Azure Work Items</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{data.workItemsCount}</p>
                </div>
                <Kanban className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </div>

          <Card className="border-border bg-card shadow-2xs">
            <CardHeader className="border-b border-border/60 pb-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base font-semibold">
                    Project Intelligence Engine
                  </CardTitle>
                </div>
                <span className="rounded-md border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {data.aiConfigured ? "Provider Connected" : "Provider Not Configured"}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-5 text-sm">
              <p className="text-muted-foreground">
                AI requirement breakdown and project Q&amp;A will use the READMEs, architecture docs, GitHub PRs, and Azure DevOps items stored in your database.
              </p>
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                AI API keys are intentionally not wired yet. When ready, add{" "}
                <code className="font-mono text-foreground">OPENAI_API_KEY</code> or AWS Bedrock credentials to{" "}
                <code className="font-mono text-foreground">.env</code> to activate live requirement analysis and Azure Boards task drafting.
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function AiPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AiContent />
    </Suspense>
  );
}
