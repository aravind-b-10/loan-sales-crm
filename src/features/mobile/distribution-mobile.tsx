"use client";

import { useState } from "react";
import { ArrowRightLeft, Check, Loader2, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { pct } from "@/lib/format";
import { autoDistributeAction, previewDistributionAction, reassignUnworkedAction } from "@/features/distribution/actions";
import type { StaffWorkload } from "@/features/distribution/components/distribution-console";

function StaffChecklist({ staff, selected, onToggle, extra }: { staff: StaffWorkload[]; selected: Set<string>; onToggle: (id: string) => void; extra: (s: StaffWorkload) => React.ReactNode }) {
  return (
    <div className="grid max-h-64 gap-1.5 overflow-y-auto">
      {staff.map((s) => (
        <button key={s.id} type="button" onClick={() => onToggle(s.id)} className={cn("flex h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm", selected.has(s.id) && "border-primary bg-primary/5")}>
          <span className={cn("grid size-5 place-items-center rounded-md border-2", selected.has(s.id) ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>{selected.has(s.id) && <Check className="size-3.5" />}</span>
          <span className="flex-1 truncate font-medium">{s.name}</span>
          <span className="text-xs text-muted-foreground">{extra(s)}</span>
        </button>
      ))}
    </div>
  );
}

export function DistributionMobile({ unassigned, staff }: { unassigned: number; staff: StaffWorkload[] }) {
  const active = staff.filter((s) => s.isActive);
  const [autoOpen, setAutoOpen] = useState(false);
  const [confirmAuto, setConfirmAuto] = useState(false);
  const [count, setCount] = useState<string>("");
  const [sel, setSel] = useState<Set<string>>(() => new Set(active.map((s) => s.id)));
  const [preview, setPreview] = useState<{ total: number; rows: { id: string; name: string; receives: number }[] } | null>(null);
  const [reOpen, setReOpen] = useState(false);
  const [confirmRe, setConfirmRe] = useState(false);
  const [from, setFrom] = useState<Set<string>>(() => new Set(staff.filter((s) => !s.isActive && s.unworked > 0).map((s) => s.id)));
  const auto = useAction();
  const prev = useAction();
  const re = useAction();
  const opts = { count: Number(count) > 0 ? Number(count) : undefined, staffIds: [...sel] };
  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); setter(n); setPreview(null); };
  const holders = staff.filter((s) => s.unworked > 0);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-2">
        <Button size="lg" className="h-14 rounded-2xl" disabled={unassigned === 0} onClick={() => setAutoOpen(true)}><Shuffle />Auto-distribute</Button>
        <Button size="lg" variant="outline" className="h-14 rounded-2xl" disabled={holders.length === 0} onClick={() => setReOpen(true)}><ArrowRightLeft />Reassign</Button>
      </div>

      <div className="grid gap-2">
        {staff.map((s) => (
          <div key={s.id} className={cn("rounded-2xl border bg-card p-3.5 shadow-xs", !s.isActive && "opacity-60")}>
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-medium">{s.name}</p>
              {!s.isActive ? <Pill tone="danger" dot={false}>Inactive</Pill> : <span className="text-xs text-muted-foreground tabular-nums">{s.callsToday}/{s.defaultDailyTarget} calls</span>}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct(s.callsToday, s.defaultDailyTarget))}%` }} /></div>
            <div className="mt-2 grid grid-cols-3 text-center text-xs text-muted-foreground">
              <span><b className="block text-sm text-foreground tabular-nums">{s.openLoad}</b>open</span>
              <span><b className="block text-sm text-foreground tabular-nums">{s.unworked}</b>not called</span>
              <span><b className="block text-sm text-foreground tabular-nums">{s.assignedToday}</b>today</span>
            </div>
          </div>
        ))}
      </div>

      <BottomSheet open={autoOpen} onOpenChange={setAutoOpen} title="Auto-distribute" description={`${unassigned} unassigned leads · equal split`}>
        <label className="mb-3 grid gap-1.5 text-sm font-medium">
          How many leads (empty = all)
          <Input type="number" inputMode="numeric" min={1} value={count} onChange={(e) => { setCount(e.target.value); setPreview(null); }} placeholder={`All ${unassigned}`} className="h-11" />
        </label>
        <p className="mb-2 text-sm font-medium">Staff ({sel.size})</p>
        <StaffChecklist staff={active} selected={sel} onToggle={(id) => toggle(sel, setSel, id)} extra={(s) => `${s.openLoad} open`} />
        {preview && (
          <div className="mt-3 flex flex-wrap gap-1.5 rounded-xl bg-muted/60 p-3">
            {preview.rows.map((r) => <span key={r.id} className="rounded-lg bg-background px-2 py-1 text-xs ring-1 ring-border">{r.name.split(" ")[0]} <b>+{r.receives}</b></span>)}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button size="lg" variant="outline" disabled={prev.pending || sel.size === 0} onClick={() => prev.run(() => previewDistributionAction(opts), { onSuccess: setPreview, refresh: false })}>{prev.pending && <Loader2 className="animate-spin" />}Preview</Button>
          <Button size="lg" disabled={sel.size === 0} onClick={() => setConfirmAuto(true)}>Distribute</Button>
        </div>
      </BottomSheet>
      <ConfirmSheet
        open={confirmAuto}
        onOpenChange={setConfirmAuto}
        title="Distribute leads?"
        description={`${opts.count ? Math.min(opts.count, unassigned) : unassigned} leads will be split equally among ${sel.size} staff.`}
        confirmLabel="Distribute"
        destructive={false}
        onConfirm={async () => {
          const r = await auto.run(() => autoDistributeAction(opts), { success: (d) => `${d.assigned} leads distributed`, onSuccess: () => { setAutoOpen(false); setPreview(null); } });
          if (!r.ok) throw new Error(r.error);
        }}
      />

      <BottomSheet open={reOpen} onOpenChange={setReOpen} title="Reassign unworked" description="Uncalled leads move equally to all other active staff">
        <StaffChecklist staff={holders} selected={from} onToggle={(id) => toggle(from, setFrom, id)} extra={(s) => `${s.unworked}${s.isActive ? "" : " · inactive"}`} />
        <Button size="lg" className="mt-4 w-full" disabled={from.size === 0} onClick={() => setConfirmRe(true)}><ArrowRightLeft />Reassign</Button>
      </BottomSheet>
      <ConfirmSheet
        open={confirmRe}
        onOpenChange={setConfirmRe}
        title="Reassign unworked leads?"
        description={`Uncalled leads from ${from.size} staff will be shared among the other active staff.`}
        confirmLabel="Reassign"
        destructive={false}
        onConfirm={async () => {
          const r = await re.run(() => reassignUnworkedAction({ fromStaffIds: [...from] }), { success: (d) => `${d.assigned} leads reassigned`, onSuccess: () => { setReOpen(false); setFrom(new Set()); } });
          if (!r.ok) throw new Error(r.error);
        }}
      />
    </>
  );
}
