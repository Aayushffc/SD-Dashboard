import { cn } from "@/lib/utils";

export interface MetricStripItem {
  label: string;
  value: string | number;
  tone?: "default" | "success" | "warning" | "danger";
}

const TONE_CLASS: Record<NonNullable<MetricStripItem["tone"]>, string> = {
  default: "text-foreground",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-rose-600 dark:text-rose-400",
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
        "grid grid-cols-2 divide-y divide-border/60 rounded-lg border border-border/60 bg-background sm:divide-x sm:divide-y-0",
        colsClass,
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3">
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "mt-1 text-lg font-semibold",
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
