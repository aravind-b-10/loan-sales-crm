import type { Metadata } from "next";
import { CalendarRange, PhoneCall, Target, Trophy } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { targetsOverview } from "@/server/services/targets";
import { ChartCard } from "@/components/charts/chart-card";
import { formatDayKey, formatDayKeyLong } from "@/components/charts/chart-colors";
import { Sparkline } from "@/components/charts/sparkline";
import { TargetMeter, achievementTone } from "@/components/charts/target-meter";
import { DateParam } from "@/components/shared/date-param";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Pill } from "@/components/shared/status-badge";
import { TabFilter } from "@/components/shared/url-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BulkDefaultButton, TargetEditor } from "@/features/targets/components/target-editor";
import { formatNumber, pct } from "@/lib/format";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Targets & performance" };

const TONE_PILL = { success: "success", primary: "primary", warning: "warning" } as const;

export default async function TargetsPage({ searchParams }: PageProps<"/admin/targets">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const o = await targetsOverview(actor, str(sp, "date"), num(sp, "days", 7));
  const isToday = o.date === o.today;
  const isFuture = o.date > o.today;
  const dateLabel = isToday ? "today" : formatDayKey(o.date);
  const met = o.rows.filter((r) => r.calls >= r.target).length;
  const teamPct = pct(o.totals.calls, o.totals.target);

  return (
    <>
      <PageHeader
        title="Targets & performance"
        description={`Daily call targets and achievement for ${formatDayKeyLong(o.date)} (IST).`}
        actions={
          <>
            <DateParam name="date" label="Date" value={o.date} />
            <BulkDefaultButton staffCount={o.rows.length} />
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Team target · ${dateLabel}`} value={formatNumber(o.totals.target)} icon={Target} hint={`${o.rows.length} active staff · ${o.overridesCount} date override${o.overridesCount === 1 ? "" : "s"}`} />
        <StatCard label="Calls made" value={formatNumber(o.totals.calls)} icon={PhoneCall} tone={achievementTone(teamPct)} progress={teamPct} hint={isFuture ? "Future date — calls appear on the day" : `${teamPct}% of the team target`} />
        <StatCard label="Connected" value={formatNumber(o.totals.connected)} icon={CalendarRange} tone="info" hint={`${pct(o.totals.connected, o.totals.calls)}% connect rate · ${o.totals.interested} interested`} />
        <StatCard label="Met their target" value={`${met} / ${o.rows.length}`} icon={Trophy} tone="success" hint={isFuture ? "—" : `${pct(met, o.rows.length)}% of staff`} />
      </div>

      <ChartCard
        title={`Targets for ${dateLabel}`}
        description="Use the pencil to set an override for this date only, or to change someone's default target."
        bodyClassName="p-0 pt-3 pb-2"
        className="mb-6"
      >
        {o.rows.length === 0 ? (
          <EmptyState icon={Target} title="No active staff" description="Add staff on the Employees page to set targets." className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Staff</TableHead>
                <TableHead className="text-right">Target</TableHead>
                <TableHead className="text-right">Calls</TableHead>
                <TableHead className="text-right">Connected</TableHead>
                <TableHead className="text-right">Interested</TableHead>
                <TableHead className="min-w-56 pr-5">Achievement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="pl-5">
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.email}</p>
                  </TableCell>
                  <TableCell>
                    <TargetEditor userId={r.id} name={r.name} date={o.date} dateLabel={dateLabel} target={r.target} defaultTarget={r.defaultTarget} override={r.override} />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{r.calls}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.connected}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.interested}</TableCell>
                  <TableCell className="pr-5">
                    <div className="flex items-center gap-3">
                      <TargetMeter value={r.calls} target={r.target} showLabel={false} className="flex-1" />
                      <Pill tone={TONE_PILL[achievementTone(r.achievement)]} dot={false} className="w-14 justify-center tabular-nums">{r.achievement}%</Pill>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ChartCard>

      <ChartCard
        title={`Performance · last ${o.days} days`}
        description={`${formatDayKey(o.histFrom)} – ${formatDayKey(o.histTo)}. Calls per day (accent) against each day's target (gray).`}
        actions={<TabFilter name="days" options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }]} />}
        bodyClassName="p-0 pt-3 pb-2"
      >
        {o.rows.length === 0 ? (
          <EmptyState icon={CalendarRange} title="Nothing to show" className="m-5" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Staff</TableHead>
                <TableHead>Calls per day vs target</TableHead>
                <TableHead className="text-right">Avg calls / day</TableHead>
                <TableHead className="text-right">Days target met</TableHead>
                <TableHead className="pr-5 text-right">Avg achievement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.rows
                .slice()
                .sort((a, b) => b.history.achievement - a.history.achievement || a.name.localeCompare(b.name))
                .map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="pl-5 font-medium">{r.name}</TableCell>
                    <TableCell>
                      <Sparkline
                        values={r.history.calls}
                        reference={r.history.targets}
                        labels={o.historyDays.map(formatDayKey)}
                        width={o.days === 30 ? 200 : 132}
                        label={`${r.name}: calls per day over the last ${o.days} days against target`}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.history.avgCalls}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.history.daysMet} / {r.history.calls.length}</TableCell>
                    <TableCell className="pr-5 text-right">
                      <Pill tone={TONE_PILL[achievementTone(r.history.achievement)]} dot={false} className="tabular-nums">{r.history.achievement}%</Pill>
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        )}
      </ChartCard>
    </>
  );
}
