import { cn } from "@/lib/utils";

export interface MetricStripItem {
  label: string;
  value: string | number;
  hint?: string;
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
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p
              className={cn(
                "text-[22px] font-semibold leading-none tracking-tight tabular-nums",
                TONE_CLASS[item.tone ?? "default"],
              )}
            >
              {item.value}
            </p>
            {item.hint && (
              <span className="truncate text-[11px] text-muted-foreground">{item.hint}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
