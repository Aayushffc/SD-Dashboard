import { Suspense } from "react";
import { hasPermission, isAdmin } from "@/lib/rbac";
import { requireAuthSession } from "@/lib/session";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

async function AuthenticatedWorkspace({ children }: { children: React.ReactNode }) {
  const session = await requireAuthSession();
  const user = {
    name: session.name,
    email: session.email,
    roles: session.roles,
    designation: session.designation,
    isAdmin: isAdmin(session),
  };

  if (!hasPermission(session, "workspace:read")) {
    return (
      <WorkspaceShell user={user}>
        <div className="mx-auto max-w-md rounded-[10px] border border-border bg-card p-6 text-center">
          <h1 className="text-base font-semibold text-foreground">No workspace access</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {session.roles.length > 0
              ? `Your role (${session.roles.join(", ")}) does not grant access to the workspace yet.`
              : "Your account has no role assigned yet."}{" "}
            Ask an administrator to assign a role with the <code>workspace:read</code>{" "}
            permission.
          </p>
        </div>
      </WorkspaceShell>
    );
  }

  return <WorkspaceShell user={user}>{children}</WorkspaceShell>;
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
