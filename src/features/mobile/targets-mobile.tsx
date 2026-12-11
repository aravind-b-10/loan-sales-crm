"use client";

import { useState } from "react";
import { Loader2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { Sparkline } from "@/components/charts/sparkline";
import { useAction } from "@/hooks/use-action";
import { pct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bulkSetDefaultAction, clearDateTargetAction, setDateTargetAction, setDefaultTargetAction } from "@/features/targets/actions";

export type TargetRowMobile = {
  id: string; name: string; defaultTarget: number; override: number | null; target: number; calls: number; connected: number;
  interested: number; achievement: number; history: { calls: number[]; targets: number[]; avgCalls: number; achievement: number; daysMet: number };
};

export function TargetsMobile({ rows, date, dateLabel, historyDays }: { rows: TargetRowMobile[]; date: string; dateLabel: string; historyDays: string[] }) {
  const [edit, setEdit] = useState<TargetRowMobile | null>(null);
  const [value, setValue] = useState("");
  const [bulk, setBulk] = useState(false);
  const [bulkValue, setBulkValue] = useState("100");
  const [confirmBulk, setConfirmBulk] = useState(false);
  const { run, pending } = useAction();
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= 500;

  return (
    <>
      <Button variant="outline" className="mb-4 h-11 w-full rounded-xl" onClick={() => setBulk(true)}><Target />Set everyone&apos;s default</Button>
      <ul className="grid gap-2.5">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => { setEdit(r); setValue(String(r.target)); }} className="w-full rounded-2xl border bg-card p-3.5 text-left shadow-xs active:scale-[0.99]">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium">{r.name}</p>
                <span className={cn("text-sm font-semibold tabular-nums", r.achievement >= 100 ? "text-emerald-600 dark:text-emerald-300" : r.achievement >= 60 ? "text-primary" : "text-amber-600 dark:text-amber-300")}>{r.achievement}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct(r.calls, r.target))}%` }} /></div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="tabular-nums">{r.calls} / {r.target}{r.override !== null ? " (override)" : ""} · {r.connected} conn · {r.interested} int</span>
                <Sparkline values={r.history.calls} reference={r.history.targets} labels={historyDays} width={84} height={24} label={`${r.name} calls per day`} />
              </div>
            </button>
          </li>
        ))}
      </ul>

      <BottomSheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={`Target · ${edit?.name ?? ""}`} description={edit ? `Default ${edit.defaultTarget}/day${edit.override !== null ? ` · ${dateLabel}: ${edit.override}` : ""} · avg ${edit.history.avgCalls}/day, met ${edit.history.daysMet} days` : undefined}>
        {edit && (
          <div className="grid gap-3">
            <Input type="number" inputMode="numeric" min={1} max={500} value={value} onChange={(e) => setValue(e.target.value)} className="h-12 text-lg" aria-label="Calls target" />
            {!valid && value !== "" && <p className="text-xs text-destructive">Enter a whole number from 1 to 500.</p>}
            <Button size="lg" disabled={!valid || pending} onClick={() => run(() => setDateTargetAction(edit.id, date, n), { success: `Target for ${dateLabel} saved`, onSuccess: () => setEdit(null) })}>{pending && <Loader2 className="animate-spin" />}Set for {dateLabel} only</Button>
            <Button size="lg" variant="outline" disabled={!valid || pending} onClick={() => run(() => setDefaultTargetAction(edit.id, n), { success: "Default target saved", onSuccess: () => setEdit(null) })}>Set as default (every day)</Button>
            {edit.override !== null && (
              <Button size="lg" variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(() => clearDateTargetAction(edit.id, date), { success: "Override removed", onSuccess: () => setEdit(null) })}>Remove override for {dateLabel}</Button>
            )}
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={bulk} onOpenChange={setBulk} title="Default target for everyone" description="Applies to every active staff member. Date overrides are kept.">
        <Input type="number" inputMode="numeric" min={1} max={500} value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className="mb-3 h-12 text-lg" aria-label="Default target" />
        <Button size="lg" className="w-full" disabled={!(Number(bulkValue) >= 1 && Number(bulkValue) <= 500)} onClick={() => setConfirmBulk(true)}>Apply to all staff</Button>
      </BottomSheet>
      <ConfirmSheet
        open={confirmBulk}
        onOpenChange={setConfirmBulk}
        title={`Set everyone's default to ${bulkValue}?`}
        description={`${rows.length} staff members will get a default of ${bulkValue} calls per day.`}
        confirmLabel="Apply"
        destructive={false}
        onConfirm={async () => {
          const r = await run(() => bulkSetDefaultAction(Number(bulkValue)), { success: "Defaults updated", onSuccess: () => setBulk(false) });
          if (!r.ok) throw new Error(r.error);
        }}
      />
    </>
  );
}
