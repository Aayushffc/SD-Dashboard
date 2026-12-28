import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { ModuleDetailWorkspace } from "@/components/modules/module-detail-workspace";
import { getModuleDetail } from "@/lib/services/modules";
import { requireAuthSession } from "@/lib/session";
import { canEditWorkspace, hasPermission } from "@/lib/rbac";

async function ModuleDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuthSession();
  const { id } = await params;
  const canEdit = canEditWorkspace(session.permissions);
  const canDelete = hasPermission(session.permissions, "module:delete");

  let result: Awaited<ReturnType<typeof getModuleDetail>> | null = null;
  let dbError: string | undefined;

  try {
    result = await getModuleDetail(id);
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  if (!result) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Module Details"
          breadcrumbs={[
            { label: "Workspace", href: "/dashboard" },
            { label: "Platform Modules", href: "/modules" },
            { label: "Module" },
          ]}
        />
        <DbSetupNotice errorMessage={dbError} />
      </div>
    );
  }

  if (!result.module) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={result.module.name}
        description={result.module.shortDescription}
        breadcrumbs={[
          { label: "Workspace", href: "/dashboard" },
          { label: "Platform Modules", href: "/modules" },
          { label: result.module.code },
        ]}
      />

      <ModuleDetailWorkspace
        module={result.module}
        users={result.users}
        releases={result.releases}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}

export default function ModuleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ModuleDetailContent params={params} />
    </Suspense>
  );
}
