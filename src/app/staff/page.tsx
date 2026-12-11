import type { Metadata } from "next";
import Link from "next/link";
import { AlarmClock, CalendarClock, Inbox, ListChecks, PhoneCall, PhoneForwarded, Sparkles, ThumbsUp, UserPlus } from "lucide-react";
import { requireStaff } from "@/server/auth/session";
import { getCallQueue, QUEUE_REASON_LABEL, queueCounts, staffToday } from "@/server/services/calls";
import { IST_OFFSET_MS } from "@/server/time";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { StartCallingButton } from "@/features/calls/components/call-panel";
import { LeadCallRow, ProgressRing, QueueReasonPill } from "@/features/calls/components/call-widgets";
import { formatTime, pct } from "@/lib/format";
import { OUTCOME_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Today" };

const OUTCOME_BAR: Record<string, string> = {
  CONNECTED: "bg-success", NO_ANSWER: "bg-muted-foreground/50", BUSY: "bg-warning", SWITCHED_OFF: "bg-muted-foreground/30",
  WRONG_NUMBER: "bg-destructive", CALLBACK: "bg-info",
};

function greeting() {
  const h = new Date(Date.now() + IST_OFFSET_MS).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function StaffToday() {
  const me = await requireStaff();
  const [today, queue, counts] = await Promise.all([staffToday(me), getCallQueue(me, { limit: 8 }), queueCounts(me)]);
  const remaining = Math.max(0, today.target - today.calls);
  const first = queue[0];
  const outcomeTotal = Object.values(today.byOutcome).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${me.name.split(" ")[0]}`}
        description={
          today.calls === 0 ? "Your calling day hasn't started yet — the queue is ready when you are."
            : remaining > 0 ? `${remaining} more call${remaining === 1 ? "" : "s"} to hit today's target.`
              : "Target reached — everything from here is a bonus."
        }
      />

      <section className="mb-6 overflow-hidden rounded-2xl border bg-card shadow-xs">
        <div className="h-1.5 bg-brand" />
        <div className="flex flex-col items-center gap-6 p-6 md:flex-row md:items-center">
          <ProgressRing value={today.calls} max={today.target}>
            <div>
              <p className="text-4xl font-semibold tracking-tight tabular-nums">{today.calls}</p>
              <p className="text-sm text-muted-foreground tabular-nums">of {today.target} calls</p>
              <p className="mt-0.5 text-xs font-medium text-primary tabular-nums">{pct(today.calls, today.target)}%</p>
            </div>
          </ProgressRing>
          <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
            <div>
              <h2 className="text-lg font-semibold">{counts.total > 0 ? `${counts.total} lead${counts.total === 1 ? "" : "s"} waiting in your queue` : "Your queue is clear"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {first ? <>Up next: <b className="text-foreground">{first.lead.name}</b> · {QUEUE_REASON_LABEL[first.reason].toLowerCase()}</> : "New leads and due follow-ups will show up here automatically."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              {[
                { label: "Follow-ups due", value: counts.dueNow, cls: "bg-warning/18 text-amber-700 dark:text-amber-300" },
                { label: "New leads", value: counts.fresh, cls: "bg-info/14 text-sky-700 dark:text-sky-300" },
                { label: "Retry", value: counts.retry, cls: "bg-violet-500/12 text-violet-700 dark:text-violet-300" },
                { label: "Later today", value: counts.laterToday, cls: "bg-muted text-muted-foreground" },
              ].map((c) => (
                <span key={c.label} className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1", c.cls)}>
                  <b className="tabular-nums">{c.value}</b>{c.label}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StartCallingButton href={first ? `/staff/leads/${first.lead.id}` : null} label={today.calls > 0 ? "Continue calling" : "Start calling"} className="w-full sm:w-auto" />
              <Link href="/staff/leads" className={buttonVariants({ variant: "outline", size: "lg" })}><ListChecks />All my leads</Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Connected today" value={today.connected} icon={PhoneForwarded} tone="success" hint={today.calls ? `${pct(today.connected, today.calls)}% of calls connected` : "No calls yet"} />
        <StatCard label="Interested today" value={today.interested} icon={ThumbsUp} tone="primary" hint="Leads moved to interested" />
        <Link href="/staff/follow-ups" className="rounded-2xl transition-transform hover:-translate-y-0.5">
          <StatCard label="Follow-ups due today" value={today.followDueToday} icon={CalendarClock} tone="warning" hint="Still to come today" className="h-full" />
        </Link>
        <Link href="/staff/follow-ups?bucket=overdue" className="rounded-2xl transition-transform hover:-translate-y-0.5">
          <StatCard label="Overdue follow-ups" value={today.followOverdue} icon={AlarmClock} tone={today.followOverdue > 0 ? "danger" : "info"} hint={today.followOverdue > 0 ? "Call these first" : "All caught up"} className="h-full" />
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <section className="overflow-hidden rounded-2xl border bg-card shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <h2 className="flex items-center gap-2 font-semibold"><PhoneCall className="size-4 text-primary" />Up next</h2>
            <span className="text-xs text-muted-foreground">Priority order</span>
          </div>
          {queue.length === 0 ? (
            <EmptyState icon={Sparkles} title="Nothing to call right now" description="Fresh leads, retries and due follow-ups appear here as soon as they are ready." className="m-4" />
          ) : (
            <ul className="divide-y">
              {queue.map((q) => (
                <LeadCallRow
                  key={q.lead.id}
                  lead={q.lead}
                  href={`/staff/leads/${q.lead.id}`}
                  meta={<><QueueReasonPill reason={q.reason} label={QUEUE_REASON_LABEL[q.reason]} dueAt={q.dueAt} />{q.note && <span className="truncate">{q.note}</span>}</>}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="mb-4 font-semibold">Today&apos;s outcomes</h2>
          {outcomeTotal === 0 ? (
            <p className="text-sm text-muted-foreground">Outcomes of your calls will show up here.</p>
          ) : (
            <ul className="grid gap-3">
              {Object.entries(today.byOutcome).map(([o, n]) => (
                <li key={o}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span>{OUTCOME_LABEL[o]}</span>
                    <span className="text-muted-foreground tabular-nums">{n} · {pct(n, outcomeTotal)}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", OUTCOME_BAR[o])} style={{ width: `${pct(n, outcomeTotal)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 font-semibold"><UserPlus className="size-4 text-primary" />Assigned to you today</h2>
          <Link href="/staff/leads?tab=new_today" className="text-sm text-primary hover:underline">{today.assignedTodayCount} lead{today.assignedTodayCount === 1 ? "" : "s"} · view all</Link>
        </div>
        {today.assignedToday.length === 0 ? (
          <EmptyState icon={Inbox} title="No new leads yet today" description="Leads your admin assigns to you today will be listed here." className="m-4" />
        ) : (
          <ul className="divide-y">
            {today.assignedToday.map((l) => (
              <LeadCallRow
                key={l.id}
                lead={l}
                href={`/staff/leads/${l.id}`}
                meta={l.lastOutcome ? undefined : <span>Assigned {formatTime(l.assignedAt)}</span>}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
