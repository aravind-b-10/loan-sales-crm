"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Date input bound to a URL search param that always shows the value in effect
 * (`value` = the server-resolved default when the param is absent).
 */
export function DateParam({ name, value, label, min, max, className }: { name: string; value: string; label: string; min?: string; max?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)}>
      <span className="whitespace-nowrap">{label}</span>
      <span className="relative">
        <Input
          key={value}
          type="date"
          defaultValue={value}
          min={min}
          max={max}
          className="w-auto"
          onChange={(e) => {
            const v = e.target.value;
            // Ignore half-typed dates; only navigate on a complete, changed value.
            if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < "2000" || v === value) return;
            const sp = new URLSearchParams(params.toString());
            sp.set(name, v);
            start(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
          }}
        />
        {pending && <Loader2 className="absolute top-1/2 -right-6 size-4 -translate-y-1/2 animate-spin" />}
      </span>
    </label>
  );
}
