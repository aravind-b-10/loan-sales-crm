"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "./native-select";
import { cn } from "@/lib/utils";

function useUrlParam() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (updates: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    sp.delete("page");
    start(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };
  return { params, set, pending };
}

export function SearchInput({ name = "q", placeholder = "Search…", className }: { name?: string; placeholder?: string; className?: string }) {
  const { params, set, pending } = useUrlParam();
  const [value, setValue] = useState(params.get(name) ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        placeholder={placeholder}
        className="pr-8 pl-9"
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => set({ [name]: v.trim() || null }), 350);
        }}
      />
      {pending ? (
        <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : value ? (
        <button type="button" aria-label="Clear search" onClick={() => { setValue(""); set({ [name]: null }); }} className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground">
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export function FilterSelect({ name, options, allLabel, className }: { name: string; options: { value: string; label: string }[]; allLabel: string; className?: string }) {
  const { params, set } = useUrlParam();
  return (
    <NativeSelect className={cn("min-w-40", className)} value={params.get(name) ?? ""} onChange={(e) => set({ [name]: e.target.value || null })} aria-label={allLabel}>
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </NativeSelect>
  );
}

export function DateFilter({ name, label, className }: { name: string; label: string; className?: string }) {
  const { params, set } = useUrlParam();
  return (
    <label className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)}>
      <span className="whitespace-nowrap">{label}</span>
      <Input type="date" value={params.get(name) ?? ""} onChange={(e) => set({ [name]: e.target.value || null })} className="w-auto" />
    </label>
  );
}

export function TabFilter({ name, options, className }: { name: string; options: { value: string; label: string; count?: number }[]; className?: string }) {
  const { params, set } = useUrlParam();
  const current = params.get(name) ?? options[0]?.value ?? "";
  return (
    <div className={cn("inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => set({ [name]: o.value === options[0]?.value ? null : o.value })}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-all",
            current === o.value && "bg-background text-foreground shadow-sm",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="rounded-full bg-foreground/8 px-1.5 text-xs tabular-nums">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
