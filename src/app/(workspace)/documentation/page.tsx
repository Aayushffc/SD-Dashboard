import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { DocumentationWorkspace } from "@/components/documentation/documentation-workspace";
import { getDocumentationData } from "@/lib/services/documentation";
import { requireAuthSession } from "@/lib/session";
import { hasPermission } from "@/lib/rbac";

async function DocumentationContent() {
  const session = await requireAuthSession();
  const canEdit = hasPermission(session.permissions, "documentation:write");

  let data: Awaited<ReturnType<typeof getDocumentationData>> | null = null;
  let dbError: string | undefined;

  try {
    data = await getDocumentationData();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database query failed.";
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Documentation"
        description="Technical specs, architecture notes, and imported repository READMEs."
      />

      {!data ? (
        <DbSetupNotice errorMessage={dbError} />
      ) : (
        <DocumentationWorkspace
          documents={data.documents}
          projects={data.projects}
          modules={data.modules}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

export default function DocumentationPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DocumentationContent />
    </Suspense>
  );
}
