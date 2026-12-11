"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, Power, ShieldCheck } from "lucide-react";
import { Fab, MEmpty } from "@/components/mobile/mobile-page";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatRelative, initials, pct } from "@/lib/format";
import { setEmployeeActiveAction } from "@/features/employees/actions";
import { EmployeeForm, ResetPasswordForm } from "@/features/employees/components/employee-form";
import type { EmployeeListRow } from "@/features/employees/components/employees-table";
import { Users } from "lucide-react";

export function EmployeesMobile({ rows, currentUserId }: { rows: EmployeeListRow[]; currentUserId: string }) {
  const [adding, setAdding] = useState(false);
  const [active, setActive] = useState<EmployeeListRow | null>(null);
  const [mode, setMode] = useState<"menu" | "edit" | "reset" | "toggle">("menu");
  const { run } = useAction();
  const open = (r: EmployeeListRow) => { setActive(r); setMode("menu"); };

  return (
    <>
      {rows.length === 0 ? <MEmpty icon={Users} title="No employees match" /> : (
        <ul className="grid gap-2.5">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => open(r)} className={`flex w-full items-center gap-3 rounded-2xl border bg-card p-3.5 text-left shadow-xs active:scale-[0.99] ${r.isActive ? "" : "opacity-60"}`}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/12 text-sm font-semibold text-primary">{initials(r.name)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-medium">{r.name}</p>
                    {r.role === "ADMIN" && <ShieldCheck className="size-4 shrink-0 text-violet-500" />}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                  {r.role === "STAFF" && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct(r.callsToday, r.defaultDailyTarget))}%` }} /></div>
                      <span className="text-[0.7rem] text-muted-foreground tabular-nums">{r.callsToday}/{r.defaultDailyTarget}</span>
                    </div>
                  )}
                </div>
                {!r.isActive && <Pill tone="danger" dot={false}>Off</Pill>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Fab onClick={() => setAdding(true)} label="Add employee"><Plus className="size-5" />Add</Fab>

      <BottomSheet open={adding} onOpenChange={setAdding} title="Add employee">
        <EmployeeForm compact onDone={() => setAdding(false)} />
      </BottomSheet>

      <BottomSheet open={!!active && mode !== "toggle"} onOpenChange={(o) => !o && setActive(null)} title={mode === "edit" ? "Edit employee" : mode === "reset" ? "Reset password" : active?.name ?? ""} description={mode === "menu" && active ? `${active.email} · ${active.role === "ADMIN" ? "Admin" : "Staff"} · last sign-in ${active.lastLoginAt ? formatRelative(active.lastLoginAt) : "never"}` : undefined}>
        {active && mode === "menu" && (
          <div className="grid gap-2">
            {active.role === "STAFF" && (
              <div className="mb-2 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-muted/60 p-3"><p className="text-xs text-muted-foreground">Calls today</p><p className="text-lg font-semibold tabular-nums">{active.callsToday} / {active.defaultDailyTarget}</p></div>
                <div className="rounded-xl bg-muted/60 p-3"><p className="text-xs text-muted-foreground">Open leads</p><p className="text-lg font-semibold tabular-nums">{active.openLeads}</p></div>
              </div>
            )}
            <button type="button" onClick={() => setMode("edit")} className="flex h-13 items-center gap-3 rounded-xl border px-4 text-left font-medium"><Pencil className="size-4 text-primary" />Edit details</button>
            <button type="button" onClick={() => setMode("reset")} className="flex h-13 items-center gap-3 rounded-xl border px-4 text-left font-medium"><KeyRound className="size-4 text-primary" />Reset password</button>
            {active.id !== currentUserId && (
              <button type="button" onClick={() => setMode("toggle")} className={`flex h-13 items-center gap-3 rounded-xl border px-4 text-left font-medium ${active.isActive ? "border-destructive/30 text-destructive" : ""}`}><Power className="size-4" />{active.isActive ? "Deactivate" : "Re-activate"}</button>
            )}
          </div>
        )}
        {active && mode === "edit" && <EmployeeForm compact employee={active} onDone={() => setActive(null)} />}
        {active && mode === "reset" && <ResetPasswordForm employee={active} onDone={() => setActive(null)} />}
      </BottomSheet>

      <ConfirmSheet
        open={!!active && mode === "toggle"}
        onOpenChange={(o) => !o && setActive(null)}
        title={active?.isActive ? `Deactivate ${active?.name}?` : `Re-activate ${active?.name}?`}
        description={active?.isActive ? "They are signed out immediately and cannot sign in until re-activated." : "They will be able to sign in again."}
        confirmLabel={active?.isActive ? "Deactivate" : "Re-activate"}
        destructive={!!active?.isActive}
        onConfirm={async () => {
          if (!active) return;
          const res = await run(() => setEmployeeActiveAction(active.id, !active.isActive));
          if (!res.ok) throw new Error(res.error);
        }}
      />
    </>
  );
}
