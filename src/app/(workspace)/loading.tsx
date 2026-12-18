export default function WorkspaceLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-border/70 pb-5">
        <div className="h-4 w-36 animate-pulse rounded bg-muted" />
        <div className="h-7 w-64 animate-pulse rounded bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-36 animate-pulse rounded-lg border border-border/60 bg-muted/40" />
        <div className="h-36 animate-pulse rounded-lg border border-border/60 bg-muted/40" />
        <div className="h-36 animate-pulse rounded-lg border border-border/60 bg-muted/40" />
      </div>
    </div>
  );
}
