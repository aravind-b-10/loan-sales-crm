"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarCheck2, Loader2, Pencil, Repeat2, Target, Undo2, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import {
  bulkSetDefaultAction, clearDateTargetAction, setDateTargetAction, setDefaultTargetAction,
} from "@/features/targets/actions";
import { TARGET_MAX, TARGET_MIN, targetValueSchema } from "@/features/targets/schemas";

function parseTarget(raw: string): number | null {
  const r = targetValueSchema.safeParse(raw.trim() === "" ? undefined : raw);
  if (!r.success) {
    toast.error(`Enter a whole number between ${TARGET_MIN} and ${TARGET_MAX}.`);
    return null;
  }
  return r.data;
}

/** Effective target cell with a popover to set an override for the chosen date or change the default. */
export function TargetEditor({ userId, name, date, dateLabel, target, defaultTarget, override }: {
  userId: string;
  name: string;
  date: string;
  dateLabel: string;
  target: number;
  defaultTarget: number;
  override: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(target));
  const { run, pending } = useAction();
  const [busy, setBusy] = useState<"date" | "default" | "clear" | null>(null);

  const go = async (kind: "date" | "default" | "clear") => {
    let n: number | null = null;
    if (kind !== "clear") {
      n = parseTarget(value);
      if (n === null) return;
    }
    setBusy(kind);
    const res = await run(() =>
      kind === "date" ? setDateTargetAction(userId, date, n!) : kind === "default" ? setDefaultTargetAction(userId, n!) : clearDateTargetAction(userId, date),
    );
    setBusy(null);
    if (res.ok) setOpen(false);
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <div className="text-right">
        <p className="font-semibold tabular-nums">{target}</p>
        {override !== null ? (
          <Pill tone="violet" dot={false} className="mt-0.5 h-5 px-2 text-[0.7rem]">Override · default {defaultTarget}</Pill>
        ) : (
          <p className="text-[0.7rem] text-muted-foreground">Default</p>
        )}
      </div>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(String(target)); }}>
        <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Edit target for ${name}`} />}>
          <Pencil />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 gap-3 rounded-xl p-4">
          <div>
            <p className="font-medium">Daily target · {name}</p>
            <p className="text-xs text-muted-foreground">Default {defaultTarget}{override !== null ? ` · override ${override} on ${dateLabel}` : ""}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`t-${userId}`} className="text-xs">Calls per day ({TARGET_MIN}–{TARGET_MAX})</Label>
            <Input
              id={`t-${userId}`} type="number" inputMode="numeric" min={TARGET_MIN} max={TARGET_MAX} value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void go("date"); } }}
              autoFocus
            />
          </div>
          <div className="grid gap-2">
            <Button disabled={pending} onClick={() => go("date")}>
              {busy === "date" ? <Loader2 className="animate-spin" /> : <CalendarCheck2 />}Set for {dateLabel} only
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => go("default")}>
              {busy === "default" ? <Loader2 className="animate-spin" /> : <Repeat2 />}Set as default (every day)
            </Button>
            {override !== null && (
              <Button variant="ghost" className="text-destructive" disabled={pending} onClick={() => go("clear")}>
                {busy === "clear" ? <Loader2 className="animate-spin" /> : <Undo2 />}Remove {dateLabel} override
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">An override applies to one date and wins over the default. Changing the default keeps existing overrides.</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** "Set everyone's default to N" with a confirmation step. */
export function BulkDefaultButton({ staffCount }: { staffCount: number }) {
  const [value, setValue] = useState("100");
  const { run } = useAction();
  return (
    <ConfirmButton
      trigger={<Button variant="outline" disabled={staffCount === 0}><Users />Set everyone&apos;s default</Button>}
      title="Set everyone's default target"
      description={`Updates the default daily target of all ${staffCount} active staff members. Date-specific overrides stay as they are.`}
      confirmLabel="Apply to everyone"
      destructive={false}
      onConfirm={async () => {
        const n = parseTarget(value);
        if (n === null) throw new Error("invalid");
        const res = await run(() => bulkSetDefaultAction(n), {
          success: (d) => (d.updated ? `Default target set to ${n} for ${d.updated} staff` : `Everyone already has a default of ${n}`),
        });
        if (!res.ok) throw new Error(res.error);
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="bulk-target" className="text-xs">New default (calls per day, {TARGET_MIN}–{TARGET_MAX})</Label>
        <div className="relative">
          <Target className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="bulk-target" type="number" inputMode="numeric" min={TARGET_MIN} max={TARGET_MAX} value={value} onChange={(e) => setValue(e.target.value)} className="pl-9" />
        </div>
      </div>
    </ConfirmButton>
  );
}
