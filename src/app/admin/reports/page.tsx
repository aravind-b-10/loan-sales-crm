import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Landmark, PhoneCall, PhoneIncoming, Target, Users } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { listAllStaff } from "@/server/services/employees";
import {
  banksReport, callsReport, defaultReportRange, employeesReport, funnelReport, schemesReport,
} from "@/server/services/reports";
import { BarList } from "@/components/charts/bar-list";
import { ChartCard } from "@/components/charts/chart-card";
import { formatDayKeyLong } from "@/components/charts/chart-colors";
import { TargetMeter } from "@/components/charts/target-meter";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { DateParam } from "@/components/shared/date-param";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Pill } from "@/components/shared/status-badge";
import { FilterSelect } from "@/components/shared/url-filters";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExportLink, Funnel, ResultsTable } from "@/features/reports/components/report-parts";
import { ReportQuerySchema } from "@/features/reports/schemas";
import { formatNumber, pct } from "@/lib/format";
import { dateKey, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const def = defaultReportRange();
  const raw = { from: dateKey(sp, "from") ?? def.from, to: dateKey(sp, "to") ?? def.to, staffId: str(sp, "staffId") };
  const staff = await listAllStaff();
  const parsed = ReportQuerySchema.safeParse(raw);

  const filters = (
    <>
      <DateParam name="from" label="From" value={raw.from} max={def.to} />
      <DateParam name="to" label="To" value={raw.to} />
      <FilterSelect name="staffId" allLabel="All employees" options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} />
    </>
  );

  if (!parsed.success) {
    return (
      <>
        <PageHeader title="Reports" description="Calls, conversion and bank results for any IST date range." />
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs">{filters}</div>
        <EmptyState
          icon={AlertTriangle}
          title="That date range can't be used"
          description={parsed.error.issues[0]?.message ?? "Check the dates."}
          action={<Link href="/admin/reports" className={buttonVariants({ variant: "outline" })}>Reset to last 30 days</Link>}
        />
      </>
    );
  }

  const q = parsed.data;
  const [calls, employees, funnel, banks, schemes] = await Promise.all([
    callsReport(actor, q),
    employeesReport(actor, q),
    funnelReport(actor, q),
    banksReport(actor, q),
    schemesReport(actor, q),
  ]);
  const who = q.staffId ? (staff.find((s) => s.id === q.staffId)?.name ?? "Unknown employee") : "All employees";
  const t = calls.totals;
  const achieved = pct(t.calls, t.target);
  const topOutcome = Math.max(1, ...calls.outcomes.map((o) => o.count));

  return (
    <>
      <PageHeader
        title="Reports"
        description={<>{who} · {formatDayKeyLong(q.from)} – {formatDayKeyLong(q.to)} (IST)</>}
      />
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs">{filters}</div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Calls" value={formatNumber(t.calls)} icon={PhoneCall} hint={`${t.elapsedDays ? formatNumber(Math.round(t.calls / t.elapsedDays)) : 0} per day on average`} />
        <StatCard label="Connected" value={formatNumber(t.connected)} icon={PhoneIncoming} tone="info" hint={`${pct(t.connected, t.calls)}% connect rate`} />
        <StatCard label="Target achievement" value={`${achieved}%`} icon={Target} tone={achieved >= 100 ? "success" : achieved >= 60 ? "primary" : "warning"} progress={achieved} hint={`Target ${formatNumber(t.target)} over ${t.elapsedDays} day${t.elapsedDays === 1 ? "" : "s"}`} />
        <StatCard label="Applications created" value={formatNumber(banks.reduce((s, b) => s + b.applications, 0))} icon={Landmark} tone="success" hint={`${funnel[0]?.count ?? 0} leads assigned in range`} />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Calls per day" description="Calls and connected calls against the summed daily target." actions={<ExportLink type="calls" q={q} />}>
          {t.calls === 0 ? (
            <EmptyState icon={PhoneCall} title="No calls in this range" className="py-10" />
          ) : (
            <TimeSeriesChart
              caption={`Calls per day, ${q.from} to ${q.to}`}
              data={calls.days}
              height={280}
              series={[
                { key: "calls", label: "Calls", color: "chart-1", kind: "area" },
                { key: "connected", label: "Connected", color: "chart-2", kind: "line" },
                { key: "target", label: "Target", color: "muted", kind: "reference" },
              ]}
            />
          )}
        </ChartCard>
        <ChartCard title="Calls by outcome" description="Share of all calls in the range.">
          {t.calls === 0 ? (
            <EmptyState title="No calls yet" className="py-10" />
          ) : (
            <BarList
              max={topOutcome}
              items={calls.outcomes.map((o) => ({
                key: o.outcome,
                name: o.label,
                label: o.label,
                value: o.count,
                display: `${pct(o.count, t.calls)}%`,
                detail: `${formatNumber(o.count)} calls`,
                muted: o.outcome !== "CONNECTED",
              }))}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        className="mb-6"
        title="Calls by employee"
        description={`Average per day over ${t.elapsedDays} elapsed day${t.elapsedDays === 1 ? "" : "s"}; target is each day's effective target.`}
        actions={<ExportLink type="employees" q={q} />}
        bodyClassName="p-0 pt-3 pb-2"
      >
        {employees.rows.length === 0 ? (
          <EmptyState icon={Users} title="No staff to report on" className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Employee</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Connected</TableHead>
                <TableHead className="text-right">Connect rate</TableHead>
                <TableHead className="text-right">Interested</TableHead>
                <TableHead className="text-right">Applications</TableHead>
                <TableHead className="min-w-56 pr-5">Avg / day vs target</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.rows.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="pl-5 font-medium">
                    {e.name}
                    {!e.isActive && <Pill tone="danger" dot={false} className="ml-2">Inactive</Pill>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(e.calls)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(e.connected)}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.connectRate}%</TableCell>
                  <TableCell className="text-right tabular-nums">{e.interested}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.applications}</TableCell>
                  <TableCell className="pr-5">
                    <div className="flex items-center gap-3">
                      <TargetMeter value={Math.round(e.avgPerDay)} target={Math.round(e.avgTarget)} className="flex-1" />
                      <span className="w-11 text-right text-xs font-medium tabular-nums">{e.achievement}%</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ChartCard>

      <ChartCard
        className="mb-6"
        title="Conversion funnel"
        description="Cohort of leads assigned in the range, followed through every later stage up to today. Each step is a subset of the one above."
        actions={<ExportLink type="funnel" q={q} />}
      >
        <Funnel steps={funnel} />
      </ChartCard>

      <ChartCard
        className="mb-6"
        title="Bank-wise results"
        description="Applications created in the range. Approval rate = approved ÷ (approved + rejected)."
        actions={<ExportLink type="banks" q={q} />}
        bodyClassName="p-0 pt-3 pb-2"
      >
        <ResultsTable rows={banks} kind="bank" />
      </ChartCard>

      <ChartCard
        title="Scheme-wise results"
        description="Applications created in the range, per loan scheme."
        actions={<ExportLink type="schemes" q={q} />}
        bodyClassName="p-0 pt-3 pb-2"
      >
        <ResultsTable rows={schemes} kind="scheme" />
      </ChartCard>
    </>
  );
}
