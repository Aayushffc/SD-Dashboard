import { cn } from "@/lib/utils";

export interface MetricStripItem {
  label: string;
  value: string | number;
  tone?: "default" | "success" | "warning" | "danger";
}

const TONE_CLASS: Record<NonNullable<MetricStripItem["tone"]>, string> = {
  default: "text-foreground",
  success: "text-status-success",
  warning: "text-status-warning",
  danger: "text-status-error",
};

export function MetricStrip({
  items,
  className,
}: {
  items: MetricStripItem[];
  className?: string;
}) {
  const colsClass =
    items.length === 3
      ? "sm:grid-cols-3"
      : items.length === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-4";

  return (
    <div
      className={cn(
        "grid grid-cols-2 divide-y divide-border/70 rounded-[10px] border border-border bg-card sm:divide-x sm:divide-y-0",
        colsClass,
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-5 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {item.label}
          </p>
          <p
            className={cn(
              "mt-1 text-[22px] font-semibold leading-none tracking-tight tabular-nums",
              TONE_CLASS[item.tone ?? "default"],
            )}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
