import { Suspense } from "react";
import { Activity, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DbSetupNotice } from "@/components/shared/db-setup-notice";
import { EmptySection, HairlineList } from "@/components/shared/hairline-list";
import { PageHeader } from "@/components/shared/page-header";
import { ActivitySkeleton } from "@/components/shared/page-skeleton";
import { formatRelativeTime } from "@/lib/constants";
import { isAdmin } from "@/lib/rbac";
import { getActivityLogsData } from "@/lib/services/dashboard";
import { requireAuthSession } from "@/lib/session";

async function ActivityContent() {
  const session = await requireAuthSession();

  if (!isAdmin(session)) {
    return (
      <div className="space-y-6 animate-enter">
        <PageHeader
          title="Recent Activities"
          description="Platform-wide audit events and automated delivery execution logs."
        />
        <div className="mx-auto max-w-md rounded-[10px] border border-border bg-card p-6 text-center">
          <ShieldAlert className="mx-auto h-6 w-6 text-destructive" />
          <h2 className="mt-2 text-sm font-semibold text-foreground">Admin Access Required</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Only workspace administrators can inspect platform activity logs.
          </p>
        </div>
      </div>
    );
  }

  let activities = null;
  let errorMsg: string | undefined;

  try {
    const res = await getActivityLogsData();
    activities = res.activities;
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Failed to load activity logs.";
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        title="Recent Activities"
        description="Admin audit stream for workspace events and scheduled delivery executions."
      />

      {!activities ? (
        <DbSetupNotice errorMessage={errorMsg} />
      ) : activities.length === 0 ? (
        <EmptySection
          icon={Activity}
          title="No activities recorded yet"
          description="Automated delivery logs and platform activity events will appear here."
        />
      ) : (
        <HairlineList>
          {activities.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{item.entityTitle}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {item.action.replaceAll("_", " ")}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {item.entityType}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{item.summary}</p>
                  {item.actor && (
                    <p className="text-[11px] text-muted-foreground/80">
                      Actor: {item.actor.name} ({item.actor.email})
                    </p>
                  )}
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {formatRelativeTime(item.createdAt)}
              </span>
            </div>
          ))}
        </HairlineList>
      )}
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <ActivityContent />
    </Suspense>
  );
}
