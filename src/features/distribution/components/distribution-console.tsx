"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft, Loader2, Shuffle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { NativeSelect } from "@/components/shared/native-select";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { autoDistributeAction, previewDistributionAction, reassignUnworkedAction } from "../actions";

export type StaffWorkload = {
  id: string; name: string; isActive: boolean; defaultDailyTarget: number;
  openLoad: number; unworked: number; assignedToday: number; callsToday: number;
};

function StaffPicker({ staff, selected, onChange, disabledIds = [] }: { staff: StaffWorkload[]; selected: Set<string>; onChange: (s: Set<string>) => void; disabledIds?: string[] }) {
  const selectable = staff.filter((s) => !disabledIds.includes(s.id));
  const all = selectable.length > 0 && selectable.every((s) => selected.has(s.id));
  return (
    <div className="rounded-xl border">
      <label className="flex items-center gap-2 border-b bg-muted/40 px-3 py-2 text-sm font-medium">
        <Checkbox checked={all} onCheckedChange={(c) => onChange(c ? new Set(selectable.map((s) => s.id)) : new Set())} />
        All ({selectable.length})
      </label>
      <div className="grid max-h-56 grid-cols-1 gap-0.5 overflow-y-auto p-1.5 sm:grid-cols-2">
        {staff.map((s) => {
          const disabled = disabledIds.includes(s.id);
          return (
            <label key={s.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/60", disabled && "opacity-40")}>
              <Checkbox
                checked={selected.has(s.id)}
                disabled={disabled}
                onCheckedChange={(c) => { const n = new Set(selected); if (c) n.add(s.id); else n.delete(s.id); onChange(n); }}
              />
              <span className="flex-1 truncate">{s.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{s.openLoad}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function AutoDistributePanel({ unassigned, staff }: { unassigned: number; staff: StaffWorkload[] }) {
  const active = useMemo(() => staff.filter((s) => s.isActive), [staff]);
  const [mode, setMode] = useState<"all" | "count">("all");
  const [count, setCount] = useState(100);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(active.map((s) => s.id)));
  const [previewState, setPreviewState] = useState<{ key: string; total: number; rows: { id: string; name: string; load: number; receives: number }[] } | null>(null);
  const { run, pending } = useAction();
  const previewAction = useAction();

  const opts = { count: mode === "count" ? count : undefined, staffIds: [...selected] };
  const optsKey = JSON.stringify(opts);
  // A preview is only shown while it matches the current options.
  const preview = previewState?.key === optsKey ? previewState : null;
  const setPreview = (p: { total: number; rows: { id: string; name: string; load: number; receives: number }[] } | null) => setPreviewState(p ? { ...p, key: optsKey } : null);

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <div className="mb-1 flex items-center gap-2">
        <div className="grid size-9 place-items-center rounded-xl bg-primary/12 text-primary"><Sparkles className="size-4.5" /></div>
        <div>
          <h2 className="font-semibold">Auto-distribute</h2>
          <p className="text-xs text-muted-foreground">Equal split of unassigned leads; extras go to whoever has the lightest open load.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as "all" | "count")} className="w-56" aria-label="How many leads">
            <option value="all">All unassigned ({unassigned})</option>
            <option value="count">A specific number</option>
          </NativeSelect>
          {mode === "count" && <Input type="number" min={1} max={unassigned} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))} className="w-28" aria-label="Number of leads" />}
        </div>
        <StaffPicker staff={active} selected={selected} onChange={setSelected} />
        {preview && (
          <div className="rounded-xl bg-muted/50 p-3">
            <p className="mb-2 text-sm font-medium">{preview.total} leads → {preview.rows.length} staff</p>
            <div className="flex flex-wrap gap-1.5">
              {preview.rows.map((r) => (
                <span key={r.id} className="rounded-lg bg-background px-2 py-1 text-xs ring-1 ring-border">
                  {r.name.split(" ")[0]} <b className="tabular-nums">+{r.receives}</b>
                </span>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={previewAction.pending || selected.size === 0 || unassigned === 0} onClick={() => previewAction.run(() => previewDistributionAction(opts), { onSuccess: setPreview, refresh: false })}>
            {previewAction.pending && <Loader2 className="animate-spin" />}Preview split
          </Button>
          <ConfirmButton
            trigger={<Button disabled={pending || selected.size === 0 || unassigned === 0}><Shuffle />Distribute now</Button>}
            title="Distribute leads?"
            description={`${mode === "all" ? unassigned : Math.min(count, unassigned)} unassigned leads will be split equally among ${selected.size} staff. Each assignment is logged.`}
            confirmLabel="Distribute"
            destructive={false}
            onConfirm={() => run(() => autoDistributeAction(opts), { success: (d) => `${d.assigned} leads distributed to ${d.staffCount} staff`, onSuccess: () => setPreview(null) })}
          />
        </div>
      </div>
    </section>
  );
}

export function ReassignPanel({ staff }: { staff: StaffWorkload[] }) {
  const holders = staff.filter((s) => s.unworked > 0);
  const [from, setFrom] = useState<Set<string>>(() => new Set(staff.filter((s) => !s.isActive && s.unworked > 0).map((s) => s.id)));
  const [hours, setHours] = useState("0");
  const { run, pending } = useAction();
  const moving = holders.filter((s) => from.has(s.id)).reduce((n, s) => n + s.unworked, 0);
  const targets = staff.filter((s) => s.isActive && !from.has(s.id));
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <div className="mb-1 flex items-center gap-2">
        <div className="grid size-9 place-items-center rounded-xl bg-warning/20 text-amber-600 dark:text-amber-300"><ArrowRightLeft className="size-4.5" /></div>
        <div>
          <h2 className="font-semibold">Reassign unworked leads</h2>
          <p className="text-xs text-muted-foreground">Leads nobody has called yet move from the selected people to everyone else, equally.</p>
        </div>
      </div>
      {holders.length === 0 ? (
        <p className="mt-4 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">Every assigned lead has been called at least once.</p>
      ) : (
        <div className="mt-4 grid gap-4">
          <div className="rounded-xl border">
            <p className="border-b bg-muted/40 px-3 py-2 text-sm font-medium">Take from</p>
            <div className="grid max-h-56 gap-0.5 overflow-y-auto p-1.5">
              {holders.map((s) => (
                <label key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/60">
                  <Checkbox checked={from.has(s.id)} onCheckedChange={(c) => { const n = new Set(from); if (c) n.add(s.id); else n.delete(s.id); setFrom(n); }} />
                  <span className="flex-1 truncate">{s.name}</span>
                  {!s.isActive && <Pill tone="danger" dot={false}>Inactive</Pill>}
                  <span className="text-xs text-muted-foreground tabular-nums">{s.unworked} unworked</span>
                </label>
              ))}
            </div>
          </div>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Only leads assigned more than
            <NativeSelect value={hours} onChange={(e) => setHours(e.target.value)} className="w-36" aria-label="Minimum age">
              <option value="0">any time ago</option>
              <option value="4">4 hours ago</option>
              <option value="24">1 day ago</option>
              <option value="48">2 days ago</option>
            </NativeSelect>
          </label>
          <ConfirmButton
            trigger={<Button variant="outline" disabled={pending || from.size === 0 || targets.length === 0}><ArrowRightLeft />Reassign {moving > 0 ? `up to ${moving}` : ""} leads</Button>}
            title="Reassign unworked leads?"
            description={`Uncalled leads from ${from.size} staff will be shared equally among ${targets.length} other active staff.`}
            confirmLabel="Reassign"
            destructive={false}
            onConfirm={() => run(() => reassignUnworkedAction({ fromStaffIds: [...from], olderThanHours: Number(hours) || undefined }), {
              success: (d) => `${d.assigned} leads reassigned`, onSuccess: () => setFrom(new Set()),
            })}
          />
        </div>
      )}
    </section>
  );
}
