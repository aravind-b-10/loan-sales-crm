import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, hint, icon: Icon, tone = "primary", progress, className }: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
  progress?: number;
  className?: string;
}) {
  const toneCls = {
    primary: "bg-primary/12 text-primary",
    success: "bg-success/15 text-emerald-600 dark:text-emerald-300",
    warning: "bg-warning/20 text-amber-600 dark:text-amber-300",
    danger: "bg-destructive/12 text-destructive",
    info: "bg-info/15 text-sky-600 dark:text-sky-300",
  }[tone];
  const barCls = { primary: "bg-primary", success: "bg-success", warning: "bg-warning", danger: "bg-destructive", info: "bg-info" }[tone];
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-card p-5 shadow-xs", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
        </div>
        {Icon && (
          <div className={cn("grid size-10 shrink-0 place-items-center rounded-xl", toneCls)}>
            <Icon className="size-5" />
          </div>
        )}
      </div>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full transition-all", barCls)} style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
