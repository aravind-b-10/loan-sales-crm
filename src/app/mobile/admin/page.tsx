import type { Metadata } from "next";
import Link from "next/link";
import { BadgeIndianRupee, CalendarClock, ChevronRight, Inbox, Sparkles, Trophy } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { adminDashboard } from "@/server/services/dashboard";
import { ProgressRing } from "@/components/charts/target-meter";
import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { MCard, MobilePage, MSection, MStat } from "@/components/mobile/mobile-page";
import { ThemeSwitcher } from "@/components/shared/theme-switcher";
import { AppStatusBadge } from "@/components/shared/status-badge";
import { formatINRCompact, formatNumber, formatRelative, initials, pct } from "@/lib/format";
import { APP_STATUS_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Home" };

export default async function MobileHome() {
  const actor = await requireAdmin();
  const d = await adminDashboard(actor);
  const k = d.kpis;
  return (
    <MobilePage title={`Hi, ${actor.name.split(" ")[0]}`} subtitle="Today on the floor" actions={<ThemeSwitcher />}>
      <MCard className="mb-4 flex items-center gap-4 overflow-hidden bg-brand p-4 text-white">
        <ProgressRing value={k.callsToday} target={k.targetToday} size={104}>
          <span className="text-xl font-semibold tabular-nums">{pct(k.callsToday, k.targetToday)}%</span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-sm text-white/80">Calls today</p>
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(k.callsToday)}</p>
          <p className="text-xs text-white/75">of {formatNumber(k.targetToday)} target · {k.activeStaff} staff</p>
          <p className="mt-1 text-xs text-white/75">{pct(k.connectedToday, k.callsToday)}% connected</p>
        </div>
      </MCard>

      <div className="mb-6 grid grid-cols-2 gap-2.5">
        <MStat label="Interested today" value={formatNumber(k.interestedToday)} hint={`${formatNumber(k.openInterested)} open`} icon={Sparkles} tone="success" />
        <Link href="/mobile/admin/follow-ups"><MStat label="Pending follow-ups" value={formatNumber(k.pendingFollowUps)} hint={`${formatNumber(k.overdueFollowUps)} overdue`} icon={CalendarClock} tone="warning" /></Link>
        <MStat label="Approved (month)" value={formatINRCompact(d.money.approvedMonth)} hint={`${formatINRCompact(d.money.approvedAll)} all time`} icon={BadgeIndianRupee} tone="info" />
        <MStat label="Disbursed (month)" value={formatINRCompact(d.money.disbursedMonth)} hint={`${formatINRCompact(d.money.disbursedAll)} all time`} icon={BadgeIndianRupee} tone="primary" />
      </div>

      {k.unassigned > 0 && (
        <Link href="/mobile/admin/distribution" className="mb-6 flex items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-3.5">
          <Inbox className="size-5 text-amber-600 dark:text-amber-300" />
          <span className="flex-1 text-sm"><b>{formatNumber(k.unassigned)}</b> unassigned leads waiting</span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      )}

      <MSection title="Last 14 days">
        <MCard className="px-2 pt-3 pb-1">
          <TimeSeriesChart
            caption="Calls per day over the last 14 days"
            data={d.trend}
            height={180}
            series={[
              { key: "calls", label: "Calls", color: "chart-1", kind: "area" },
              { key: "connected", label: "Connected", color: "chart-2", kind: "line" },
              { key: "target", label: "Target", color: "muted", kind: "reference" },
            ]}
          />
        </MCard>
      </MSection>

      <MSection title="Applications by stage" action={<Link href="/mobile/admin/applications" className="text-xs font-medium text-primary">View all</Link>}>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none">
          {d.stages.map((s) => (
            <Link key={s.status} href={`/mobile/admin/applications?status=${s.status}`} className="w-32 shrink-0 rounded-2xl border bg-card p-3 shadow-xs">
              <p className="text-xl font-semibold tabular-nums">{s.count}</p>
              <p className="truncate text-xs text-muted-foreground">{APP_STATUS_LABEL[s.status]}</p>
              <p className="mt-1 text-xs font-medium">{formatINRCompact(s.amount)}</p>
            </Link>
          ))}
        </div>
      </MSection>

      <MSection title="Leaderboard today">
        <MCard className="grid gap-3 p-3">
          {d.leaderboard.slice(0, 10).map((r) => (
            <div key={r.id} className="flex items-center gap-3">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold", r.rank === 1 ? "bg-amber-500/15 text-amber-600" : r.rank === 2 ? "bg-slate-400/20 text-slate-500" : r.rank === 3 ? "bg-orange-600/15 text-orange-700 dark:text-orange-400" : "text-muted-foreground")}>
                {r.rank <= 3 ? <Trophy className="size-3.5" /> : r.rank}
              </span>
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-[0.65rem] font-semibold text-primary">{initials(r.name)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-sm"><span className="truncate font-medium">{r.name}</span><span className="text-xs tabular-nums">{r.calls}/{r.target}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct(r.calls, r.target))}%` }} /></div>
              </div>
            </div>
          ))}
        </MCard>
      </MSection>

      <MSection title="Recent application updates">
        <div className="grid gap-2">
          {d.recent.slice(0, 6).map((r) => (
            <Link key={r.id} href={`/mobile/admin/applications/${r.applicationId}`} className="rounded-2xl border bg-card p-3 shadow-xs">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{r.leadName}</span><AppStatusBadge status={r.to} /></div>
              <p className="mt-1 text-xs text-muted-foreground">{r.applicationNo} · {r.bank} · {formatINRCompact(r.amount)} · {formatRelative(r.at)}</p>
            </Link>
          ))}
        </div>
      </MSection>
    </MobilePage>
  );
}
