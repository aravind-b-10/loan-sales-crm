"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { APP_STATUS_TONE } from "@/components/shared/status-badge";
import { formatINRCompact, formatNumber } from "@/lib/format";
import { APP_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

const DOT: Record<string, string> = {
  warning: "bg-warning", info: "bg-info", violet: "bg-violet-500", success: "bg-success", danger: "bg-destructive", primary: "bg-primary", neutral: "bg-muted-foreground",
};

/** Clickable per-stage summary (count + money). Clicking toggles the ?status= filter. */
export function PipelineChips({ stages }: { stages: Array<{ status: string; count: number; amount: number }> }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("status");
  const total = stages.reduce((n, s) => n + s.count, 0);
  const href = (status: string | null) => {
    const sp = new URLSearchParams(params.toString());
    sp.delete("page");
    if (status) sp.set("status", status);
    else sp.delete("status");
    return `${pathname}${sp.size ? `?${sp}` : ""}`;
  };
  return (
    <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
      <Link
        href={href(null)}
        scroll={false}
        className={cn(
          "rounded-2xl border bg-card p-3 shadow-xs transition-colors hover:border-primary/40",
          !current && "border-primary ring-1 ring-primary/40",
        )}
      >
        <p className="min-h-8 text-xs leading-4 font-medium text-muted-foreground">All stages</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{formatNumber(total)}</p>
        <p className="text-xs text-muted-foreground">applications</p>
      </Link>
      {stages.map((s) => {
        const active = current === s.status;
        return (
          <Link
            key={s.status}
            href={href(active ? null : s.status)}
            scroll={false}
            className={cn(
              "rounded-2xl border bg-card p-3 shadow-xs transition-colors hover:border-primary/40",
              active && "border-primary ring-1 ring-primary/40",
            )}
          >
            <p className="flex min-h-8 items-start gap-1.5 text-xs leading-4 font-medium text-muted-foreground">
              <span className={cn("mt-1 size-2 shrink-0 rounded-full", DOT[APP_STATUS_TONE[s.status] ?? "neutral"])} />
              {APP_STATUS_LABEL[s.status]}
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatNumber(s.count)}</p>
            <p className="truncate text-xs text-muted-foreground tabular-nums">{formatINRCompact(s.amount)}</p>
          </Link>
        );
      })}
    </div>
  );
}
