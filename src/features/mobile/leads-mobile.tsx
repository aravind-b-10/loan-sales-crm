"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, CheckSquare, FileUp, Phone, Plus, UserPlus, UserSquare2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Fab, MEmpty } from "@/components/mobile/mobile-page";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { NativeSelect } from "@/components/shared/native-select";
import { LeadStatusBadge } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { LOAN_TYPE_LABEL, OUTCOME_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { assignLeadsAction } from "@/features/distribution/actions";
import { LeadForm } from "@/features/leads/components/lead-form";
import type { LeadListRow } from "@/features/leads/components/leads-table";
import { MobileImport } from "./import-mobile";

export function LeadCard({ lead, href, selected, onSelect }: { lead: LeadListRow; href: string; selected?: boolean; onSelect?: () => void }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{lead.name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatPhone(lead.phone)}{lead.city ? ` · ${lead.city}` : ""}</p>
        </div>
        <LeadStatusBadge status={lead.status} />
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{lead.loanType ? LOAN_TYPE_LABEL[lead.loanType] : "Loan type n/a"} · {formatINRCompact(lead.loanAmount)}</span>
        <span className="shrink-0">{lead.assignedTo ? lead.assignedTo.name.split(" ")[0] : "Unassigned"}</span>
      </div>
      {lead.lastOutcome && <p className="mt-1 text-[0.7rem] text-muted-foreground">Last: {OUTCOME_LABEL[lead.lastOutcome]} · {formatRelative(lead.lastCalledAt)} · {lead.callCount} calls</p>}
    </>
  );
  if (onSelect) {
    return (
      <button type="button" onClick={onSelect} className={cn("relative w-full rounded-2xl border bg-card p-3.5 pl-12 text-left shadow-xs", selected && "border-primary ring-2 ring-primary/30")}>
        <span className={cn("absolute top-4 left-3.5 grid size-6 place-items-center rounded-md border-2", selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
          {selected && <Check className="size-4" />}
        </span>
        {body}
      </button>
    );
  }
  return (
    <div className="relative rounded-2xl border bg-card shadow-xs active:scale-[0.99]">
      <Link href={href} className="block p-3.5 pr-14">{body}</Link>
      <a href={`tel:+91${lead.phone}`} className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-primary/10 text-primary" aria-label={`Call ${lead.name}`}><Phone className="size-4.5" /></a>
    </div>
  );
}

export function AssignSheet({ open, onOpenChange, leadIds, staff, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; leadIds: string[]; staff: { id: string; name: string }[]; onDone?: () => void }) {
  const [to, setTo] = useState("");
  const { run, pending } = useAction();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={`Assign ${leadIds.length} lead${leadIds.length === 1 ? "" : "s"}`}>
      <div className="grid max-h-80 gap-1.5 overflow-y-auto">
        {staff.map((s) => (
          <button key={s.id} type="button" onClick={() => setTo(s.id)} className={cn("flex h-12 items-center justify-between rounded-xl border px-4 text-left text-sm font-medium", to === s.id && "border-primary bg-primary/5 text-primary")}>
            {s.name}{to === s.id && <Check className="size-4" />}
          </button>
        ))}
      </div>
      <Button size="lg" className="mt-4 w-full" disabled={!to || pending} onClick={() => run(() => assignLeadsAction(leadIds, to), {
        success: (d) => `${d.assigned} assigned${d.skipped ? ` · ${d.skipped} skipped` : ""}`,
        onSuccess: () => { onOpenChange(false); setTo(""); onDone?.(); },
      })}>
        <UserPlus />Assign
      </Button>
    </BottomSheet>
  );
}

export function LeadsMobile({ rows, staff, base = "/mobile/admin/leads" }: { rows: LeadListRow[]; staff: { id: string; name: string }[]; base?: string }) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assigning, setAssigning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const router = useRouter();
  const selectable = rows.filter((r) => r.status !== "CONVERTED" && r.status !== "CLOSED");

  return (
    <>
      <div className="mb-3 flex gap-2">
        <Button variant="outline" className="h-10 flex-1 rounded-xl" onClick={() => { setSelecting((s) => !s); setSelected(new Set()); }}>
          {selecting ? <><X />Cancel</> : <><CheckSquare />Select</>}
        </Button>
        <Button variant="outline" className="h-10 flex-1 rounded-xl" onClick={() => setImporting(true)}><FileUp />Import</Button>
      </div>
      {rows.length === 0 ? <MEmpty icon={UserSquare2} title="No leads found" description="Change the filters or add a lead." /> : (
        <ul className="grid gap-2.5">
          {rows.map((r) => (
            <li key={r.id}>
              {selecting ? (
                selectable.includes(r) ? (
                  <LeadCard lead={r} href="" selected={selected.has(r.id)} onSelect={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} />
                ) : <div className="opacity-50"><LeadCard lead={r} href={`${base}/${r.id}`} /></div>
              ) : <LeadCard lead={r} href={`${base}/${r.id}`} />}
            </li>
          ))}
        </ul>
      )}

      {selecting ? (
        <div className="absolute inset-x-3 bottom-20 z-20 flex items-center gap-2 rounded-2xl border bg-popover p-2 pl-4 shadow-xl">
          <button type="button" className="text-sm font-medium" onClick={() => setSelected(selected.size === selectable.length ? new Set() : new Set(selectable.map((r) => r.id)))}>
            {selected.size === selectable.length && selectable.length > 0 ? "Clear" : "All"}
          </button>
          <span className="flex-1 text-sm text-muted-foreground">{selected.size} selected</span>
          <Button disabled={selected.size === 0} onClick={() => setAssigning(true)}><UserPlus />Assign</Button>
        </div>
      ) : (
        <Fab onClick={() => setAdding(true)} label="Add lead"><Plus className="size-5" />Lead</Fab>
      )}

      <AssignSheet open={assigning} onOpenChange={setAssigning} leadIds={[...selected]} staff={staff} onDone={() => { setSelected(new Set()); setSelecting(false); }} />
      <BottomSheet open={adding} onOpenChange={setAdding} title="Add a lead">
        <LeadForm compact staff={staff} onDone={(id) => { setAdding(false); if (id) router.push(`${base}/${id}`); }} />
      </BottomSheet>
      <BottomSheet open={importing} onOpenChange={setImporting} title="Import leads" description="CSV or Excel · Name and Phone required">
        <MobileImport onDone={() => setImporting(false)} />
      </BottomSheet>
    </>
  );
}

export function StaffPickerInline({ staff, value, onChange }: { staff: { id: string; name: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value)} className="[&_select]:h-11" aria-label="Staff">
      <option value="">Choose staff…</option>
      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </NativeSelect>
  );
}
