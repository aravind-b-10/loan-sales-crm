import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { listAllStaff } from "@/server/services/employees";
import { banksReport, callsReport, defaultReportRange, employeesReport, funnelReport, schemesReport } from "@/server/services/reports";
import { BarList } from "@/components/charts/bar-list";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { MCard, MEmpty, MobilePage, MSection, MStat } from "@/components/mobile/mobile-page";
import { DateParam } from "@/components/shared/date-param";
import { FilterSelect } from "@/components/shared/url-filters";
import { Funnel, exportHref } from "@/features/reports/components/report-parts";
import { ReportQuerySchema, type ReportType, type ReportQuery } from "@/features/reports/schemas";
import { formatINRCompact, formatNumber, pct } from "@/lib/format";
import { dateKey, str } from "@/lib/search-params";
import { AlertTriangle } from "lucide-react";

export const metadata: Metadata = { title: "Reports" };

function Csv({ type, q }: { type: ReportType; q: ReportQuery }) {
  return <a href={exportHref(type, q)} className="flex items-center gap-1 text-xs font-medium text-primary"><Download className="size-3.5" />CSV</a>;
}

export default async function MobileReports({ searchParams }: PageProps<"/mobile/admin/reports">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const def = defaultReportRange();
  const raw = { from: dateKey(sp, "from") ?? def.from, to: dateKey(sp, "to") ?? def.to, staffId: str(sp, "staffId") };
  const staff = await listAllStaff();
  const parsed = ReportQuerySchema.safeParse(raw);
  const filters = (
    <MCard className="mb-4 grid gap-2 p-3">
      <div className="grid grid-cols-2 gap-2">
        <DateParam name="from" label="From" value={raw.from} max={def.to} />
        <DateParam name="to" label="To" value={raw.to} />
      </div>
      <FilterSelect name="staffId" allLabel="All employees" options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} className="[&_select]:h-11" />
    </MCard>
  );
  if (!parsed.success) {
    return (
      <MobilePage title="Reports" back="/mobile/admin">
        {filters}
        <MEmpty icon={AlertTriangle} title="That date range can't be used" description={parsed.error.issues[0]?.message} />
      </MobilePage>
    );
  }
  const q = parsed.data;
  const [calls, employees, funnel, banks, schemes] = await Promise.all([callsReport(actor, q), employeesReport(actor, q), funnelReport(actor, q), banksReport(actor, q), schemesReport(actor, q)]);
  const t = calls.totals;
  const results = (rows: typeof banks, sub: (r: (typeof banks)[number]) => string | null) =>
    rows.filter((r) => r.applications > 0).length === 0 ? <MEmpty icon={AlertTriangle} title="No applications in this range" /> : (
      <div className="grid gap-2">
        {rows.filter((r) => r.applications > 0).map((r) => (
          <MCard key={r.id} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{r.name}</p>{sub(r) && <p className="truncate text-xs text-muted-foreground">{sub(r)}</p>}</div>
              <span className="text-sm font-semibold tabular-nums">{r.applications}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[0.7rem] text-muted-foreground">
              <span><b className="block text-sm text-foreground">{r.approved}</b>approved</span>
              <span><b className="block text-sm text-foreground">{r.approvalRate ?? "—"}{r.approvalRate !== null ? "%" : ""}</b>approval</span>
              <span><b className="block text-sm text-foreground">{formatINRCompact(r.disbursedAmount)}</b>disbursed</span>
            </div>
          </MCard>
        ))}
      </div>
    );

  return (
    <MobilePage title="Reports" subtitle={`${q.from} → ${q.to} (IST)`} back="/mobile/admin">
      {filters}
      <div className="mb-6 grid grid-cols-2 gap-2.5">
        <MStat label="Calls" value={formatNumber(t.calls)} hint={`${t.elapsedDays ? Math.round(t.calls / t.elapsedDays) : 0}/day`} />
        <MStat label="Connected" value={`${pct(t.connected, t.calls)}%`} hint={`${formatNumber(t.connected)} calls`} tone="info" />
        <MStat label="Target hit" value={`${pct(t.calls, t.target)}%`} hint={`of ${formatNumber(t.target)}`} tone="success" />
        <MStat label="Applications" value={formatNumber(banks.reduce((s, b) => s + b.applications, 0))} tone="warning" />
      </div>
      <MSection title="Calls per day" action={<Csv type="calls" q={q} />}>
        <MCard className="px-2 pt-3 pb-1">
          {t.calls === 0 ? <p className="p-4 text-sm text-muted-foreground">No calls in this range.</p> : (
            <TimeSeriesChart caption="Calls per day" data={calls.days} height={180} series={[
              { key: "calls", label: "Calls", color: "chart-1", kind: "area" },
              { key: "connected", label: "Connected", color: "chart-2", kind: "line" },
              { key: "target", label: "Target", color: "muted", kind: "reference" },
            ]} />
          )}
        </MCard>
      </MSection>
      <MSection title="By outcome">
        <MCard><BarList items={calls.outcomes.map((o) => ({ key: o.outcome, name: o.label, label: o.label, value: o.count, display: `${pct(o.count, t.calls)}%`, muted: o.outcome !== "CONNECTED" }))} /></MCard>
      </MSection>
      <MSection title="By employee" action={<Csv type="employees" q={q} />}>
        <div className="grid gap-2">
          {employees.rows.map((e) => (
            <MCard key={e.id} className="p-3">
              <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-medium">{e.name}</p><span className="text-xs tabular-nums">{e.achievement}% of target</span></div>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">{formatNumber(e.calls)} calls · {e.connectRate}% connect · {e.interested} interested · {e.applications} apps · {e.avgPerDay}/day</p>
            </MCard>
          ))}
        </div>
      </MSection>
      <MSection title="Conversion funnel" action={<Csv type="funnel" q={q} />}>
        <MCard><Funnel steps={funnel} /></MCard>
      </MSection>
      <MSection title="Bank-wise" action={<Csv type="banks" q={q} />}>{results(banks, () => null)}</MSection>
      <MSection title="Scheme-wise" action={<Csv type="schemes" q={q} />}>{results(schemes, (r) => r.bank)}</MSection>
    </MobilePage>
  );
}
