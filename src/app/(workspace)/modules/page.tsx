import { Suspense } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ModulesCatalogue } from "@/components/modules/modules-catalogue";
import { RoadmapWorkspace } from "@/components/roadmap/roadmap-workspace";
import { getModulesList } from "@/lib/services/modules";
import { getRoadmapData } from "@/lib/services/roadmap";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace, hasPermission } from "@/lib/rbac";

async function ModulesAndRoadmapContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireAuthSession();
  const { tab } = await searchParams;
  const defaultTab = tab === "roadmap" ? "roadmap" : "modules";

  const canEditModules = canEditWorkspace(session.role);
  const canEditRoadmap = hasPermission(session.role, "roadmap:write");

  let modulesData: Awaited<ReturnType<typeof getModulesList>> | null = null;
  let roadmapData: Awaited<ReturnType<typeof getRoadmapData>> | null = null;
  let dbError: string | undefined;

  try {
    [modulesData, roadmapData] = await Promise.all([getModulesList(), getRoadmapData()]);
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8 animate-enter">
      <PageHeader
        title="Modules & Roadmap"
        description="Platform modules linked directly to releases R1–R5 and delivery milestones."
      />

      {!modulesData || !roadmapData ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <Tabs defaultValue={defaultTab} className="space-y-6">
          <TabsList>
            <TabsTrigger value="modules">
              Modules ({modulesData.modules.length})
            </TabsTrigger>
            <TabsTrigger value="roadmap">
              Roadmap &amp; Releases ({roadmapData.releases.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="modules">
            <ModulesCatalogue
              modules={modulesData.modules}
              users={modulesData.users}
              releases={modulesData.releases}
              canEdit={canEditModules}
            />
          </TabsContent>

          <TabsContent value="roadmap">
            <RoadmapWorkspace
              releases={roadmapData.releases}
              allModules={roadmapData.allModules}
              canEdit={canEditRoadmap}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default function ModulesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ModulesAndRoadmapContent searchParams={searchParams} />
    </Suspense>
  );
}
