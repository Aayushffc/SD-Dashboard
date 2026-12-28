import { Suspense } from "react";
import { requireAuthSession } from "@/lib/session";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

async function AuthenticatedWorkspace({ children }: { children: React.ReactNode }) {
  const session = await requireAuthSession();

  return (
    <WorkspaceShell
      user={{
        name: session.name,
        email: session.email,
        roles: session.roles,
        designation: session.designation,
      }}
    >
      {children}
    </WorkspaceShell>
  );
}

function WorkspaceShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-background">
      <div className="hidden w-64 shrink-0 border-r border-border bg-sidebar md:block" />
      <div className="flex-1 p-8">
        <div className="h-7 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-4 w-80 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<WorkspaceShellSkeleton />}>
      <AuthenticatedWorkspace>{children}</AuthenticatedWorkspace>
    </Suspense>
  );
}
