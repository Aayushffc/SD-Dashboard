export function qaStatusDotClass(status: string): string {
  switch (status) {
    case "PASSED":
    case "APPROVED":
      return "bg-status-success";
    case "FAILED":
    case "BLOCKED":
      return "bg-destructive";
    case "RUNNING":
    case "PENDING":
      return "bg-status-warning";
    default:
      return "bg-muted-foreground/50";
  }
}

export function qaStatusBadgeClass(status: string): string {
  switch (status) {
    case "PASSED":
    case "APPROVED":
      return "border-status-success/40 bg-status-success/10 text-status-success";
    case "FAILED":
    case "BLOCKED":
      return "border-destructive/40 bg-destructive/10 text-destructive";
    case "RUNNING":
    case "PENDING":
      return "border-status-warning/40 bg-status-warning/10 text-status-warning";
    default:
      return "border-border bg-muted/40 text-muted-foreground";
  }
}
