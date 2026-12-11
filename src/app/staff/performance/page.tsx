import type { Metadata } from "next";
import { BadgeIndianRupee, FileStack, Landmark, Medal, PhoneIncoming, Sparkles } from "lucide-react";
import { requireStaff } from "@/server/auth/session";
import { myPerformance } from "@/server/services/dashboard";
import { BarList } from "@/components/charts/bar-list";
import { ChartCard } from "@/components/charts/chart-card";
import { ProgressRing, achievementTone } from "@/components/charts/target-meter";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { AppStatusBadge } from "@/components/shared/status-badge";
import { formatINR, formatINRCompact, formatNumber, pct } from "@/lib/format";
import { APP_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My performance" };

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export default async function MyPerformancePage() {
  const me = await requireStaff();
  const p = await myPerformance(me);
  const todayPct = pct(p.today.calls, p.today.target);
  const left = Math.max(0, p.today.target - p.today.calls);
  const tone = achievementTone(todayPct);
  const totalApps = p.stages.reduce((s, r) => s + r.count, 0);
  const podium = p.rank.position <= 3 && p.today.calls > 0;

  return (
    <>
      <PageHeader title="My performance" description="Your calls, conversions and applications. Days are counted in IST." />

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <section className="flex items-center gap-6 rounded-2xl border bg-card p-6 shadow-xs lg:col-span-2">
          <ProgressRing value={p.today.calls} target={p.today.target} size={136}>
            <div>
              <p className="text-3xl font-semibold tracking-tight">{todayPct}%</p>
              <p className="text-xs text-muted-foreground">of target</p>
            </div>
          </ProgressRing>
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">Today vs target</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight">
              {p.today.calls}<span className="text-xl font-normal text-muted-foreground"> / {p.today.target} calls</span>
            </p>
            <p className={cn("mt-2 text-sm", tone === "success" ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")}>
              {left === 0 ? "Target met — great work!" : `${left} more call${left === 1 ? "" : "s"} to reach today's target.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span><b className="font-semibold text-foreground tabular-nums">{p.today.connected}</b> connected</span>
              <span><b className="font-semibold text-foreground tabular-nums">{p.today.interested}</b> interested</span>
            </div>
          </div>
        </section>
        <section className="relative overflow-hidden rounded-2xl border bg-card p-6 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Your rank today</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight">{ordinal(p.rank.position)}</p>
              <p className="mt-1 text-sm text-muted-foreground">of {p.rank.of} on calls made today</p>
            </div>
            <span className={cn("grid size-12 place-items-center rounded-2xl", podium ? "bg-amber-500/15 text-amber-500" : "bg-primary/10 text-primary")}>
              <Medal className="size-6" />
            </span>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {p.today.calls === 0 ? "Log your first call to get on the board." : podium ? "You're on the podium — keep it up." : "Every call moves you up the board."}
          </p>
        </section>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Calls · last 30 days" value={formatNumber(p.totals.calls)} icon={PhoneIncoming} tone={achievementTone(pct(p.totals.calls, p.totals.target))} progress={pct(p.totals.calls, p.totals.target)} hint={`${pct(p.totals.calls, p.totals.target)}% of target · met on ${p.totals.daysMet} of 30 days`} />
        <StatCard label="Interested · 30 days" value={formatNumber(p.totals.interested)} icon={Sparkles} tone="success" hint={`${pct(p.totals.connected, p.totals.calls)}% of calls connected`} />
        <StatCard label="Approved amount" value={formatINRCompact(p.money.approvedMonth)} icon={BadgeIndianRupee} tone="success" hint={`This month · ${formatINRCompact(p.money.approvedAll)} all time`} />
        <StatCard label="Disbursed amount" value={formatINRCompact(p.money.disbursedMonth)} icon={Landmark} tone="primary" hint={`This month · ${formatINRCompact(p.money.disbursedAll)} all time`} />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="My calls per day vs target" description="Last 30 days.">
          <TimeSeriesChart
            caption="My calls, connected calls and target per day, last 30 days"
            data={p.series.map((d) => ({ day: d.day, calls: d.calls, connected: d.connected, target: d.target }))}
            height={280}
            series={[
              { key: "calls", label: "Calls", color: "chart-1", kind: "area" },
              { key: "connected", label: "Connected", color: "chart-2", kind: "line" },
              { key: "target", label: "Target", color: "muted", kind: "reference" },
            ]}
          />
        </ChartCard>
        <ChartCard title="Outcome mix" description="Last 30 days, share of my calls.">
          {p.totals.calls === 0 ? (
            <EmptyState title="No calls in the last 30 days" className="py-10" />
          ) : (
            <BarList
              items={p.outcomes.map((o) => ({
                key: o.outcome, name: o.label, label: o.label, value: o.count,
                display: `${pct(o.count, p.totals.calls)}%`, detail: `${formatNumber(o.count)} calls`, muted: o.outcome !== "CONNECTED",
              }))}
            />
          )}
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Interested leads and conversions per day" description={`Last 30 days · ${p.totals.interested} interested, ${p.totals.applications} applications created.`}>
          <TimeSeriesChart
            caption="Interested leads and applications created per day, last 30 days"
            data={p.series.map((d) => ({ day: d.day, interested: d.interested, applications: d.applications }))}
            height={240}
            series={[
              { key: "interested", label: "Interested", color: "chart-1", kind: "bar" },
              { key: "applications", label: "Applications (conversions)", color: "chart-2", kind: "bar" },
            ]}
          />
        </ChartCard>
        <ChartCard title="My applications by stage" description={`${totalApps} applications · approved ${formatINRCompact(p.money.approvedAll)}, disbursed ${formatINRCompact(p.money.disbursedAll)}.`}>
          {totalApps === 0 ? (
            <EmptyState icon={FileStack} title="No applications yet" description="Convert an interested lead to start one." className="py-8" />
          ) : (
            <BarList
              items={p.stages.map((s) => ({
                key: s.status,
                name: APP_STATUS_LABEL[s.status] ?? s.status,
                label: <AppStatusBadge status={s.status} />,
                value: s.count,
                display: formatNumber(s.count),
                detail: s.count ? `${formatINRCompact(s.amount)} loan value` : undefined,
                muted: s.status === "CLOSED" || s.status === "REJECTED",
              }))}
            />
          )}
          <p className="mt-4 text-xs text-muted-foreground" title={formatINR(p.money.approvedAll)}>
            Approved this month: {p.money.approvedMonthCount} · disbursed this month: {p.money.disbursedMonthCount}
          </p>
        </ChartCard>
      </div>
    </>
  );
}
