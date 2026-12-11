"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, UserPlus, UserSquare2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { LeadStatusBadge, OutcomeBadge } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatDate, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { LOAN_TYPE_LABEL } from "@/lib/labels";
import { assignLeadsAction } from "@/features/distribution/actions";
import { LeadForm } from "./lead-form";

export type LeadListRow = {
  id: string; name: string; phone: string; city: string | null; loanType: string | null; loanAmount: number | null;
  status: string; source: string; createdAt: Date; lastCalledAt: Date | null; lastOutcome: string | null; callCount: number;
  assignedTo: { id: string; name: string; isActive: boolean } | null;
};

export function AddLeadButton({ staff }: { staff: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus />Add lead</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Add a lead</DialogTitle></DialogHeader>
          <LeadForm staff={staff} onDone={(id) => { setOpen(false); if (id) router.push(`/admin/leads/${id}`); }} />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function LeadsTable({ rows, staff, basePath = "/admin/leads", selectable = true }: {
  rows: LeadListRow[];
  staff: { id: string; name: string }[];
  basePath?: string;
  selectable?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignTo, setAssignTo] = useState("");
  const { run, pending } = useAction();
  const assignable = rows.filter((r) => r.status !== "CONVERTED" && r.status !== "CLOSED");
  const allSelected = assignable.length > 0 && assignable.every((r) => selected.has(r.id));

  if (rows.length === 0) return <EmptyState icon={UserSquare2} title="No leads found" description="Adjust the filters, add a lead or import a file." />;

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="relative">
      <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox checked={allSelected} onCheckedChange={(c) => setSelected(c ? new Set(assignable.map((r) => r.id)) : new Set())} aria-label="Select all" />
                </TableHead>
              )}
              <TableHead>Customer</TableHead>
              <TableHead>Requirement</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead>Last call</TableHead>
              <TableHead>Added</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const locked = r.status === "CONVERTED" || r.status === "CLOSED";
              return (
                <TableRow key={r.id} data-state={selected.has(r.id) ? "selected" : undefined}>
                  {selectable && (
                    <TableCell>
                      <Checkbox checked={selected.has(r.id)} disabled={locked} onCheckedChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} />
                    </TableCell>
                  )}
                  <TableCell>
                    <Link href={`${basePath}/${r.id}`} className="font-medium hover:text-primary hover:underline">{r.name}</Link>
                    <p className="text-xs text-muted-foreground tabular-nums">{formatPhone(r.phone)}{r.city ? ` · ${r.city}` : ""}</p>
                  </TableCell>
                  <TableCell>
                    <p>{r.loanType ? LOAN_TYPE_LABEL[r.loanType] : "—"}</p>
                    <p className="text-xs text-muted-foreground">{formatINRCompact(r.loanAmount)}</p>
                  </TableCell>
                  <TableCell><LeadStatusBadge status={r.status} /></TableCell>
                  <TableCell>
                    {r.assignedTo ? (
                      <span className={r.assignedTo.isActive ? "" : "text-destructive"}>{r.assignedTo.name}{!r.assignedTo.isActive && " (inactive)"}</span>
                    ) : <span className="text-muted-foreground">Unassigned</span>}
                  </TableCell>
                  <TableCell>
                    {r.lastOutcome ? (
                      <div className="flex flex-col items-start gap-1">
                        <OutcomeBadge outcome={r.lastOutcome} />
                        <span className="text-xs text-muted-foreground">{formatRelative(r.lastCalledAt)} · {r.callCount} calls</span>
                      </div>
                    ) : <span className="text-muted-foreground">Not called</span>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(r.createdAt)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {selected.size > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center gap-3 rounded-2xl border bg-popover/95 p-2 pl-4 shadow-xl backdrop-blur animate-in slide-in-from-bottom-4 fade-in-0">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <NativeSelect value={assignTo} onChange={(e) => setAssignTo(e.target.value)} className="w-52" aria-label="Assign to staff">
            <option value="">Assign to…</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
          <Button
            disabled={!assignTo || pending}
            onClick={() => run(() => assignLeadsAction([...selected], assignTo), {
              success: (d) => `${d.assigned} lead${d.assigned === 1 ? "" : "s"} assigned${d.skipped ? ` · ${d.skipped} skipped` : ""}`,
              onSuccess: () => { setSelected(new Set()); setAssignTo(""); },
            })}
          >
            <UserPlus />Assign
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setSelected(new Set())} aria-label="Clear selection"><X /></Button>
        </div>
      )}
    </div>
  );
}
