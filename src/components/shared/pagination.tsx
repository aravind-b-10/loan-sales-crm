"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

export function Pagination({ page, pageSize, total, className }: { page: number; pageSize: number; total: number; className?: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("page", String(p));
    return `${pathname}?${sp.toString()}`;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = "inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-sm transition-colors hover:bg-muted";
  return (
    <div className={cn("flex items-center justify-between gap-3 text-sm text-muted-foreground", className)}>
      <span className="tabular-nums">
        {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link className={btn} href={href(page - 1)} scroll={false}><ChevronLeft className="size-4" />Prev</Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")}><ChevronLeft className="size-4" />Prev</span>
        )}
        <span className="tabular-nums">{page} / {pages}</span>
        {page < pages ? (
          <Link className={btn} href={href(page + 1)} scroll={false}>Next<ChevronRight className="size-4" /></Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")}>Next<ChevronRight className="size-4" /></span>
        )}
      </div>
    </div>
  );
}
