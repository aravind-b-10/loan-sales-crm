"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Horizontally scrolling filter chips bound to a URL search param. */
export function ChipFilter({ name, options, className }: { name: string; options: { value: string; label: string; count?: number }[]; className?: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const current = params.get(name) ?? options[0]?.value ?? "";
  return (
    <div className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            const sp = new URLSearchParams(params.toString());
            if (o.value === options[0]?.value) sp.delete(name); else sp.set(name, o.value);
            sp.delete("page");
            start(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
          }}
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
            current === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground",
          )}
        >
          {pending && current !== o.value ? null : null}
          {o.label}
          {o.count !== undefined && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", current === o.value ? "bg-white/20" : "bg-muted")}>{o.count}</span>}
        </button>
      ))}
      {pending && <Loader2 className="my-auto size-4 shrink-0 animate-spin text-muted-foreground" />}
    </div>
  );
}

export function MobilePager({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => { const sp = new URLSearchParams(params.toString()); sp.set("page", String(p)); return `${pathname}?${sp}`; };
  const cls = "grid size-11 place-items-center rounded-full border bg-card";
  return (
    <div className="mt-4 flex items-center justify-center gap-4 text-sm text-muted-foreground">
      {page > 1 ? <Link href={href(page - 1)} className={cls} aria-label="Previous page"><ChevronLeft className="size-5" /></Link> : <span className={cn(cls, "opacity-40")}><ChevronLeft className="size-5" /></span>}
      <span className="tabular-nums">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className={cls} aria-label="Next page"><ChevronRight className="size-5" /></Link> : <span className={cn(cls, "opacity-40")}><ChevronRight className="size-5" /></span>}
    </div>
  );
}
