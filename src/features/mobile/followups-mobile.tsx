"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock, CheckCircle2, Clock, Phone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { MEmpty } from "@/components/mobile/mobile-page";
import { LeadStatusBadge, Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cancelFollowUpAction, completeFollowUpAction, rescheduleFollowUpAction } from "@/features/followups/actions";
import { FOLLOW_UP_PRESETS, followUpBounds, followUpPreset } from "@/features/followups/presets";

export type MobileFollowUp = {
  id: string; dueAt: Date; note: string | null; status: string; completedAt: Date | null;
  user: { id: string; name: string };
  lead: { id: string; name: string; phone: string; city: string | null; status: string };
};

export function FollowUpsMobile({ rows }: { rows: MobileFollowUp[] }) {
  const [active, setActive] = useState<MobileFollowUp | null>(null);
  const [mode, setMode] = useState<"menu" | "reschedule" | "cancel">("menu");
  const [due, setDue] = useState("");
  const { run, pending } = useAction();
  const now = new Date();

  if (rows.length === 0) return <MEmpty icon={CalendarClock} title="Nothing here" description="No follow-ups in this list." />;

  return (
    <>
      <ul className="grid gap-2.5">
        {rows.map((f) => {
          const overdue = f.status === "PENDING" && new Date(f.dueAt) < now;
          return (
            <li key={f.id}>
              <button type="button" onClick={() => { setActive(f); setMode("menu"); }} className={cn("w-full rounded-2xl border bg-card p-3.5 text-left shadow-xs active:scale-[0.99]", overdue && "border-destructive/40 bg-destructive/[0.03]")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{f.lead.name}</p>
                    <p className="text-xs text-muted-foreground">{formatPhone(f.lead.phone)} · {f.user.name}</p>
                  </div>
                  {f.status === "PENDING" ? <Pill tone={overdue ? "danger" : "warning"}>{overdue ? "Overdue" : "Due"}</Pill> : <Pill tone={f.status === "DONE" ? "success" : "neutral"}>{f.status === "DONE" ? "Done" : "Cancelled"}</Pill>}
                </div>
                <p className={cn("mt-2 flex items-center gap-1.5 text-sm", overdue && "text-destructive")}><Clock className="size-3.5" />{formatDateTime(f.dueAt)} · {formatRelative(f.dueAt)}</p>
                {f.note && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{f.note}</p>}
              </button>
            </li>
          );
        })}
      </ul>

      <BottomSheet open={!!active && mode !== "cancel"} onOpenChange={(o) => !o && setActive(null)} title={active?.lead.name ?? ""} description={active ? `Due ${formatDateTime(active.dueAt)} · ${active.user.name}` : undefined}>
        {active && mode === "menu" && (
          <div className="grid gap-2">
            <div className="mb-1 flex items-center gap-2"><LeadStatusBadge status={active.lead.status} />{active.note && <span className="truncate text-xs text-muted-foreground">{active.note}</span>}</div>
            <a href={`tel:+91${active.lead.phone}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground"><Phone className="size-4" />Call {formatPhone(active.lead.phone)}</a>
            <Link href={`/mobile/admin/leads/${active.lead.id}`} className="flex h-12 items-center justify-center rounded-xl border font-medium">Open lead</Link>
            {active.status === "PENDING" && (
              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" className="h-12 flex-col gap-0.5 text-xs" disabled={pending} onClick={() => run(() => completeFollowUpAction(active.id), { success: "Marked done", onSuccess: () => setActive(null) })}><CheckCircle2 />Done</Button>
                <Button variant="outline" className="h-12 flex-col gap-0.5 text-xs" onClick={() => { setDue(followUpPreset("tomorrow") ?? ""); setMode("reschedule"); }}><CalendarClock />Reschedule</Button>
                <Button variant="outline" className="h-12 flex-col gap-0.5 text-xs text-destructive" onClick={() => setMode("cancel")}><XCircle />Cancel</Button>
              </div>
            )}
          </div>
        )}
        {active && mode === "reschedule" && (
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              {FOLLOW_UP_PRESETS.map((p) => {
                const v = followUpPreset(p.id);
                return v ? <button key={p.id} type="button" onClick={() => setDue(v)} className={cn("h-10 rounded-full border px-3.5 text-sm", due === v && "border-primary bg-primary/10 text-primary")}>{p.label}</button> : null;
              })}
            </div>
            <Input type="datetime-local" value={due} min={followUpBounds().min} max={followUpBounds().max} onChange={(e) => setDue(e.target.value)} className="h-11" aria-label="New due time (IST)" />
            <Button size="lg" disabled={!due || pending} onClick={() => run(() => rescheduleFollowUpAction({ id: active.id, dueAt: due }), { success: "Rescheduled", onSuccess: () => setActive(null) })}>Save new time</Button>
          </div>
        )}
      </BottomSheet>
      <ConfirmSheet
        open={!!active && mode === "cancel"}
        onOpenChange={(o) => { if (!o) setActive(null); }}
        title="Cancel this follow-up?"
        description="It will be removed from the follow-up lists."
        confirmLabel="Cancel follow-up"
        onConfirm={async () => {
          if (!active) return;
          const r = await run(() => cancelFollowUpAction(active.id));
          if (!r.ok) throw new Error(r.error);
        }}
      />
    </>
  );
}
