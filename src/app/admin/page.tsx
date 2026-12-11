import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeIndianRupee, CalendarClock, Inbox, Landmark, PhoneCall, PhoneIncoming, Sparkles } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { adminDashboard } from "@/server/services/dashboard";
import { ChartCard } from "@/components/charts/chart-card";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { achievementTone } from "@/components/charts/target-meter";
import { formatDayKeyLong } from "@/components/charts/chart-colors";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { buttonVariants } from "@/components/ui/button";
import { Leaderboard } from "@/features/dashboard/components/leaderboard";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import { StagePipeline } from "@/features/dashboard/components/stage-pipeline";
import { formatINRCompact, formatNumber, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

function MoneyTile({ label, icon: Icon, month, monthCount, all, allCount, tone }: {
  label: string; icon: typeof Landmark; month: number; monthCount: number; all: number; allCount: number; tone: "success" | "primary";
}) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("grid size-9 place-items-center rounded-xl", tone === "success" ? "bg-success/15 text-emerald-600 dark:text-emerald-300" : "bg-primary/12 text-primary")}>
          <Icon className="size-[1.1rem]" />
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <p className="text-2xl font-semibold tracking-tight" title={`${formatNumber(month)} INR`}>{formatINRCompact(month)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">This month · {monthCount} loans</p>
        </div>
        <div className="border-l pl-4">
          <p className="text-2xl font-semibold tracking-tight text-muted-foreground" title={`${formatNumber(all)} INR`}>{formatINRCompact(all)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">All time · {allCount} loans</p>
        </div>
      </div>
    </div>
  );
}

export default async function AdminDashboard() {
  const actor = await requireAdmin();
  const d = await adminDashboard(actor);
  const k = d.kpis;
  const achieved = pct(k.callsToday, k.targetToday);
  const tone = achievementTone(achieved);
  const trendCalls = d.trend.reduce((s, t) => s + t.calls, 0);
  const trendTarget = d.trend.reduce((s, t) => s + t.target, 0);

  return (
    <>
      <PageHeader
        title={`Good day, ${actor.name.split(" ")[0]}`}
        description={`How the floor is doing on ${formatDayKeyLong(d.today)} (IST).`}
        actions={
          <>
            <Link href="/admin/targets" className={buttonVariants({ variant: "outline" })}>Targets</Link>
            <Link href="/admin/reports" className={buttonVariants()}>Reports<ArrowUpRight /></Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Calls today"
          value={<>{formatNumber(k.callsToday)}<span className="text-base font-normal text-muted-foreground"> / {formatNumber(k.targetToday)}</span></>}
          icon={PhoneCall}
          tone={tone}
          progress={achieved}
          hint={`${achieved}% of the team target · ${k.activeStaff} active staff`}
        />
        <StatCard
          label="Connected rate today"
          value={`${pct(k.connectedToday, k.callsToday)}%`}
          icon={PhoneIncoming}
          tone="info"
          hint={`${formatNumber(k.connectedToday)} of ${formatNumber(k.callsToday)} calls connected`}
        />
        <StatCard
          label="Interested leads"
          value={<>{formatNumber(k.interestedToday)}<span className="text-base font-normal text-muted-foreground"> today</span></>}
          icon={Sparkles}
          tone="success"
          hint={`${formatNumber(k.openInterested)} interested leads still open`}
        />
        <StatCard
          label="Pending follow-ups"
          value={formatNumber(k.pendingFollowUps)}
          icon={CalendarClock}
          tone={k.overdueFollowUps > 0 ? "danger" : "warning"}
          hint={k.overdueFollowUps > 0 ? <span className="font-medium text-destructive">{formatNumber(k.overdueFollowUps)} overdue</span> : "Nothing overdue"}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Calls per day vs team target"
          description={`Last 14 days · ${formatNumber(trendCalls)} calls against ${formatNumber(trendTarget)} target (${pct(trendCalls, trendTarget)}%)`}
        >
          <TimeSeriesChart
            caption="Calls, connected calls and team target per day, last 14 days"
            data={d.trend}
            height={280}
            series={[
              { key: "calls", label: "Calls", color: "chart-1", kind: "area" },
              { key: "connected", label: "Connected", color: "chart-2", kind: "line" },
              { key: "target", label: "Team target", color: "muted", kind: "reference" },
            ]}
          />
        </ChartCard>
        <div className="grid gap-4">
          <MoneyTile label="Approved amount" icon={BadgeIndianRupee} tone="success" month={d.money.approvedMonth} monthCount={d.money.approvedMonthCount} all={d.money.approvedAll} allCount={d.money.approvedAllCount} />
          <MoneyTile label="Disbursed amount" icon={Landmark} tone="primary" month={d.money.disbursedMonth} monthCount={d.money.disbursedMonthCount} all={d.money.disbursedAll} allCount={d.money.disbursedAllCount} />
          <Link href="/admin/distribution" className="group rounded-2xl border bg-card p-5 shadow-xs transition-colors hover:border-primary/40">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Unassigned leads</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{formatNumber(k.unassigned)}</p>
              </div>
              <span className="grid size-9 place-items-center rounded-xl bg-warning/20 text-amber-600 dark:text-amber-300"><Inbox className="size-[1.1rem]" /></span>
            </div>
            <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground group-hover:text-primary">
              {k.unassigned > 0 ? "Distribute now" : "Pool is empty"}<ArrowUpRight className="size-3.5" />
            </p>
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Today's leaderboard" description="Ranked by calls today; conversions = applications created this month." bodyClassName="p-0 pt-3 pb-2">
          <Leaderboard rows={d.leaderboard} />
        </ChartCard>
        <ChartCard title="Applications by stage" description="All applications, in pipeline order.">
          <StagePipeline stages={d.stages} />
        </ChartCard>
      </div>

      <ChartCard className="mt-6" title="Recent activity" description="Latest application status changes.">
        <RecentActivity items={d.recent} />
      </ChartCard>
    </>
  );
}
