"use client";

import { useState } from "react";
import { KeyRound, MoreHorizontal, Pencil, Plus, Power, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatRelative, initials, pct } from "@/lib/format";
import { setEmployeeActiveAction } from "../actions";
import { EmployeeForm, ResetPasswordForm, type EmployeeRow } from "./employee-form";

export type EmployeeListRow = EmployeeRow & { callsToday: number; openLeads: number; lastLoginAt: Date | null };

export function AddEmployeeButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus />Add employee</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Add employee</DialogTitle></DialogHeader>
          <EmployeeForm onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EmployeesTable({ rows, currentUserId }: { rows: EmployeeListRow[]; currentUserId: string }) {
  const [editing, setEditing] = useState<EmployeeListRow | null>(null);
  const [resetting, setResetting] = useState<EmployeeListRow | null>(null);
  const [toggling, setToggling] = useState<EmployeeListRow | null>(null);
  const { run } = useAction();

  if (rows.length === 0) return <EmptyState icon={Users} title="No employees match" description="Try a different search or filter." />;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Employee</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Calls today</TableHead>
              <TableHead className="text-right">Open leads</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className={r.isActive ? "" : "opacity-60"}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-full bg-primary/12 text-xs font-semibold text-primary">{initials(r.name)}</span>
                    <div className="min-w-0">
                      <p className="font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  {r.role === "ADMIN" ? <Pill tone="violet" dot={false}><ShieldCheck className="size-3" />Admin</Pill> : <Pill tone="neutral" dot={false}>Staff</Pill>}
                </TableCell>
                <TableCell>{r.isActive ? <Pill tone="success">Active</Pill> : <Pill tone="danger">Deactivated</Pill>}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.role === "STAFF" ? (
                    <span>
                      <span className="font-medium">{r.callsToday}</span>
                      <span className="text-muted-foreground"> / {r.defaultDailyTarget}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{pct(r.callsToday, r.defaultDailyTarget)}%</span>
                    </span>
                  ) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.role === "STAFF" ? r.openLeads : "—"}</TableCell>
                <TableCell className="text-muted-foreground">{r.lastLoginAt ? formatRelative(r.lastLoginAt) : "Never"}</TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`} />}>
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => setEditing(r)}><Pencil />Edit details</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setResetting(r)}><KeyRound />Reset password</DropdownMenuItem>
                      {r.id !== currentUserId && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant={r.isActive ? "destructive" : "default"} onClick={() => setToggling(r)}>
                            <Power />{r.isActive ? "Deactivate" : "Re-activate"}
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Edit {editing?.name}</DialogTitle></DialogHeader>
          {editing && <EmployeeForm employee={editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!resetting} onOpenChange={(o) => !o && setResetting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reset password</DialogTitle></DialogHeader>
          {resetting && <ResetPasswordForm employee={resetting} onDone={() => setResetting(null)} />}
        </DialogContent>
      </Dialog>
      {toggling && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setToggling(null)}
          title={toggling.isActive ? `Deactivate ${toggling.name}?` : `Re-activate ${toggling.name}?`}
          description={toggling.isActive ? "They are signed out immediately and cannot sign in. Their leads stay assigned until you reassign them from Distribution." : "They will be able to sign in again."}
          confirmLabel={toggling.isActive ? "Deactivate" : "Re-activate"}
          destructive={toggling.isActive}
          onConfirm={() => run(() => setEmployeeActiveAction(toggling.id, !toggling.isActive), { onSuccess: () => setToggling(null) })}
        />
      )}
    </>
  );
}
