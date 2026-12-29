import { cn } from "@/lib/utils";

function Shimmer({ className }: { className?: string }) {
  return <div className={cn("skeleton-shimmer rounded", className)} />;
}

function HeaderSkeleton({
  hasActions = false,
  hasSubBadges = false,
}: {
  hasActions?: boolean;
  hasSubBadges?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-border/70 pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-2">
        <Shimmer className="h-7 w-56" />
        <Shimmer className="h-4 w-88 max-w-full" />
        {hasSubBadges && (
          <div className="flex items-center gap-2 pt-1">
            <Shimmer className="h-5 w-16 rounded-full" />
            <Shimmer className="h-5 w-20 rounded-full" />
            <Shimmer className="h-5 w-28 rounded-full" />
          </div>
        )}
      </div>
      {hasActions && (
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-24 rounded-md" />
          <Shimmer className="h-8 w-28 rounded-md" />
        </div>
      )}
    </div>
  );
}

function MetricStripSkeleton({ count = 4 }: { count?: number }) {
  const colsClass =
    count === 3
      ? "sm:grid-cols-3"
      : count === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-4";

  return (
    <div
      className={cn(
        "grid grid-cols-2 divide-y divide-border/70 rounded-[10px] border border-border bg-card sm:divide-x sm:divide-y-0",
        colsClass,
      )}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="space-y-2.5 px-5 py-4">
          <Shimmer className="h-3 w-20" />
          <div className="flex items-baseline justify-between gap-2">
            <Shimmer className="h-6 w-12" />
            <Shimmer className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

function TabsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-3">
      {Array.from({ length: count }).map((_, idx) => (
        <Shimmer
          key={idx}
          className={cn("h-8 rounded-md", idx === 0 ? "w-24" : "w-28")}
        />
      ))}
    </div>
  );
}

function HairlineRowsSkeleton({
  rows = 5,
  withMeta = true,
  withRightAction = false,
}: {
  rows?: number;
  withMeta?: boolean;
  withRightAction?: boolean;
}) {
  return (
    <div className="divide-y divide-border/70 rounded-[10px] border border-border bg-card">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <Shimmer className="h-4 w-48 max-w-[65%]" />
              <Shimmer className="h-4 w-14 rounded-full" />
            </div>
            {withMeta && <Shimmer className="h-3 w-72 max-w-[80%]" />}
          </div>
          {withRightAction ? (
            <Shimmer className="h-7 w-20 shrink-0 rounded-md" />
          ) : (
            <Shimmer className="h-4 w-14 shrink-0" />
          )}
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton hasActions />
      <HairlineRowsSkeleton rows={5} withRightAction />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8">
      <HeaderSkeleton />
      <MetricStripSkeleton count={4} />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Shimmer className="h-4 w-24" />
              <Shimmer className="h-3.5 w-28" />
            </div>
            <HairlineRowsSkeleton rows={3} />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Shimmer className="h-4 w-32" />
              <Shimmer className="h-3.5 w-32" />
            </div>
            <HairlineRowsSkeleton rows={3} />
          </div>
        </div>
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-32" />
            <Shimmer className="h-3.5 w-16" />
          </div>
          <div className="divide-y divide-border/70 border-y border-border/70">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 px-1 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Shimmer className="h-3.5 w-3.5 shrink-0 rounded-full" />
                  <div className="space-y-1.5">
                    <Shimmer className="h-3.5 w-44" />
                    <Shimmer className="h-3 w-32" />
                  </div>
                </div>
                <Shimmer className="h-3 w-12 shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ActivitySkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton />
      <HairlineRowsSkeleton rows={8} withMeta />
    </div>
  );
}

export function ProjectsSkeleton() {
  return (
    <div className="space-y-8">
      <HeaderSkeleton />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Shimmer className="h-4 w-56" />
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-32 rounded-md" />
          <Shimmer className="h-8 w-28 rounded-md" />
        </div>
      </div>
      <MetricStripSkeleton count={4} />
      <div className="divide-y divide-border/70 border-y border-border/70">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="flex flex-col justify-between gap-4 px-2 py-4 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <Shimmer className="h-5 w-48" />
                <Shimmer className="h-4 w-14" />
                <Shimmer className="h-4 w-16 rounded-full" />
              </div>
              <Shimmer className="h-3.5 w-96 max-w-full" />
            </div>
            <div className="flex items-center gap-2">
              <Shimmer className="h-7 w-24 rounded-md" />
              <Shimmer className="h-7 w-20 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProjectDetailSkeleton() {
  return (
    <div className="space-y-8">
      <HeaderSkeleton hasActions />
      <MetricStripSkeleton count={4} />
      <TabsSkeleton count={6} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <Shimmer className="h-4 w-36" />
          <HairlineRowsSkeleton rows={3} />
        </div>
        <div className="space-y-3">
          <Shimmer className="h-4 w-40" />
          <HairlineRowsSkeleton rows={3} />
        </div>
      </div>
      <HairlineRowsSkeleton rows={4} withRightAction />
    </div>
  );
}

export function RepoWorkspaceSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton hasActions hasSubBadges />
      <MetricStripSkeleton count={3} />
      <TabsSkeleton count={9} />
      <div className="space-y-3 rounded-[10px] border border-border bg-card p-4">
        <Shimmer className="h-4 w-40" />
        <div className="flex gap-2">
          <Shimmer className="h-9 flex-1 rounded-md" />
          <Shimmer className="h-9 w-24 rounded-md" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          <Shimmer className="h-4 w-36" />
          <HairlineRowsSkeleton rows={4} />
        </div>
        <div className="space-y-2.5">
          <Shimmer className="h-4 w-32" />
          <HairlineRowsSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}

export function AiWorkspaceSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton />
      <TabsSkeleton count={2} />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 rounded-[10px] border border-border bg-card p-5 lg:col-span-5">
          <Shimmer className="h-4 w-36" />
          <Shimmer className="h-9 w-full rounded-md" />
          <Shimmer className="h-9 w-full rounded-md" />
          <Shimmer className="h-44 w-full rounded-md" />
          <Shimmer className="h-9 w-full rounded-md" />
        </div>
        <div className="space-y-4 rounded-[10px] border border-border bg-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <Shimmer className="h-5 w-48" />
            <Shimmer className="h-8 w-24 rounded-md" />
          </div>
          <Shimmer className="h-4 w-full" />
          <Shimmer className="h-4 w-5/6" />
          <Shimmer className="h-32 w-full rounded-md" />
          <Shimmer className="h-28 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function TicketsSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton />
      <TabsSkeleton count={2} />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 rounded-[10px] border border-border bg-card p-5 lg:col-span-5">
          <Shimmer className="h-9 w-full rounded-md" />
          <Shimmer className="h-9 w-full rounded-md" />
          <Shimmer className="h-36 w-full rounded-md" />
          <div className="flex justify-end">
            <Shimmer className="h-9 w-36 rounded-md" />
          </div>
        </div>
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-44" />
            <div className="flex gap-2">
              <Shimmer className="h-8 w-28 rounded-md" />
              <Shimmer className="h-8 w-32 rounded-md" />
            </div>
          </div>
          <HairlineRowsSkeleton rows={5} withRightAction />
        </div>
      </div>
    </div>
  );
}

export function ReleasesSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton hasActions />
      <MetricStripSkeleton count={4} />
      <TabsSkeleton count={4} />
      <div className="flex flex-wrap items-center gap-2">
        <Shimmer className="h-9 w-64 rounded-md" />
        <Shimmer className="h-9 w-36 rounded-md" />
        <Shimmer className="h-9 w-36 rounded-md" />
      </div>
      <HairlineRowsSkeleton rows={5} withRightAction />
    </div>
  );
}

export function ReleaseDetailSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton hasActions hasSubBadges />
      <TabsSkeleton count={4} />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-[10px] border border-border bg-card p-5 lg:col-span-8">
          <Shimmer className="h-6 w-56" />
          <Shimmer className="h-4 w-full" />
          <Shimmer className="h-4 w-4/5" />
          <Shimmer className="h-48 w-full rounded-md" />
        </div>
        <div className="space-y-4 lg:col-span-4">
          <HairlineRowsSkeleton rows={4} withMeta={false} />
        </div>
      </div>
    </div>
  );
}

export function SchedulerSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton hasActions />
      <TabsSkeleton count={6} />
      <MetricStripSkeleton count={4} />
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <Shimmer className="h-4 w-40" />
          <HairlineRowsSkeleton rows={4} withRightAction />
        </div>
        <div className="space-y-3">
          <Shimmer className="h-4 w-36" />
          <HairlineRowsSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}

export function QaSkeleton() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Shimmer className="h-8 w-52 rounded-md" />
          <Shimmer className="h-8 w-60 rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-28 rounded-md" />
          <Shimmer className="h-8 w-28 rounded-md" />
        </div>
      </div>
      <MetricStripSkeleton count={3} />
      <TabsSkeleton count={3} />
      <Shimmer className="h-11 w-full rounded-lg" />
      <HairlineRowsSkeleton rows={5} withRightAction />
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-8">
      <HeaderSkeleton />
      <TabsSkeleton count={3} />
      <div className="space-y-4">
        <Shimmer className="h-4 w-44" />
        <HairlineRowsSkeleton rows={4} withRightAction />
      </div>
      <div className="space-y-4">
        <Shimmer className="h-4 w-40" />
        <HairlineRowsSkeleton rows={4} />
      </div>
    </div>
  );
}
