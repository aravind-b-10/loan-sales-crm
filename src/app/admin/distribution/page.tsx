import type { Metadata } from "next";
import { AlertTriangle, Inbox, PhoneCall, UserCheck, Users } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { distributionOverview } from "@/server/services/distribution";
import { listLeads } from "@/server/services/leads";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { Pill } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AutoDistributePanel, ReassignPanel } from "@/features/distribution/components/distribution-console";
import { LeadsTable } from "@/features/leads/components/leads-table";
import { formatNumber, pct } from "@/lib/format";
import { num } from "@/lib/search-params";

export const metadata: Metadata = { title: "Distribution" };

export default async function DistributionPage({ searchParams }: PageProps<"/admin/distribution">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const [ov, pool] = await Promise.all([
    distributionOverview(actor),
    listLeads(actor, { status: "NEW", page: num(sp, "page"), pageSize: 20, sort: "oldest" }),
  ]);
  const active = ov.staff.filter((s) => s.isActive);
  const totalUnworked = ov.staff.reduce((n, s) => n + s.unworked, 0);
  const assignedToday = ov.staff.reduce((n, s) => n + s.assignedToday, 0);
  return (
    <>
      <PageHeader title="Lead distribution" description="Morning routine: import, distribute equally, then rebalance anything left uncalled." />
      {ov.inactiveHoldingLeads > 0 && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <p><b>{ov.inactiveHoldingLeads} open leads</b> belong to deactivated staff. Use <i>Reassign unworked leads</i> below, or open a lead to move it individually.</p>
        </div>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Unassigned pool" value={formatNumber(ov.unassigned)} icon={Inbox} tone="warning" />
        <StatCard label="Active staff" value={active.length} icon={Users} tone="info" hint={`≈ ${active.length ? Math.floor(ov.unassigned / active.length) : 0} leads each`} />
        <StatCard label="Assigned today" value={formatNumber(assignedToday)} icon={UserCheck} tone="success" />
        <StatCard label="Assigned but not called" value={formatNumber(totalUnworked)} icon={PhoneCall} tone="danger" />
      </div>
      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <AutoDistributePanel unassigned={ov.unassigned} staff={ov.staff} />
        <ReassignPanel staff={ov.staff} />
      </div>

      <h2 className="mb-3 text-lg font-semibold">Staff workload</h2>
      <div className="mb-8 overflow-hidden rounded-2xl border bg-card shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Staff</TableHead><TableHead className="text-right">Open leads</TableHead><TableHead className="text-right">Not yet called</TableHead>
              <TableHead className="text-right">Assigned today</TableHead><TableHead className="w-64">Calls today</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ov.staff.map((s) => (
              <TableRow key={s.id} className={s.isActive ? "" : "opacity-60"}>
                <TableCell className="font-medium">{s.name} {!s.isActive && <Pill tone="danger" dot={false} className="ml-2">Inactive</Pill>}</TableCell>
                <TableCell className="text-right tabular-nums">{s.openLoad}</TableCell>
                <TableCell className="text-right tabular-nums">{s.unworked}</TableCell>
                <TableCell className="text-right tabular-nums">{s.assignedToday}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct(s.callsToday, s.defaultDailyTarget))}%` }} /></div>
                    <span className="w-16 text-right text-xs tabular-nums">{s.callsToday}/{s.defaultDailyTarget}</span>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <h2 className="mb-1 text-lg font-semibold">Assign manually</h2>
      <p className="mb-3 text-sm text-muted-foreground">Select unassigned leads (oldest first) and pick a staff member.</p>
      <LeadsTable rows={pool.rows} staff={active.map((s) => ({ id: s.id, name: s.name }))} />
      <Pagination page={pool.page} pageSize={pool.pageSize} total={pool.total} className="mt-4" />
    </>
  );
}
