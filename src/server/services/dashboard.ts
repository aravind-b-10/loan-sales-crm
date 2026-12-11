import "server-only";
import { db } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import { assertAdmin, type Actor } from "@/server/policies";
import { effectiveTargets } from "@/server/services/targets-core";
import { effectiveTargetsForRange } from "@/server/services/targets";
import { dailyApplications, dailyCallCounts, dailyInterested, interestedByUser } from "@/server/services/reports";
import { addDaysKey, eachDayKey, istDateKey, istDayRange, istRangeFromKey, istRangeFromKeys } from "@/server/time";
import { APP_STATUSES, OUTCOME_LABEL, OUTCOMES } from "@/lib/labels";

/** UTC start of the current IST calendar month. */
function istMonthStart(todayKey: string) {
  return istRangeFromKey(`${todayKey.slice(0, 8)}01`).start;
}

type StageRow = { status: string; count: number; amount: number };

/** Applications per status with the latest known amount (disbursed → approved → requested). */
async function stageBreakdown(ownerId?: string) {
  const rows = ownerId
    ? await db.$queryRaw<StageRow[]>`
      SELECT status::text AS status, count(*)::int AS count,
             COALESCE(sum(COALESCE("disbursedAmount", "approvedAmount", "requestedAmount")), 0)::float8 AS amount
      FROM "LoanApplication" WHERE "ownerId" = ${ownerId} GROUP BY 1`
    : await db.$queryRaw<StageRow[]>`
      SELECT status::text AS status, count(*)::int AS count,
             COALESCE(sum(COALESCE("disbursedAmount", "approvedAmount", "requestedAmount")), 0)::float8 AS amount
      FROM "LoanApplication" GROUP BY 1`;
  const map = new Map(rows.map((r) => [r.status, r]));
  return APP_STATUSES.map((s) => ({ status: s, count: map.get(s)?.count ?? 0, amount: map.get(s)?.amount ?? 0 }));
}

type MoneyRow = { approvedMonth: number; approvedAll: number; approvedMonthCount: number; approvedAllCount: number; disbursedMonth: number; disbursedAll: number; disbursedMonthCount: number; disbursedAllCount: number };

async function moneyTotals(monthStart: Date, ownerId?: string): Promise<MoneyRow> {
  const sql = ownerId
    ? db.$queryRaw<MoneyRow[]>`
      SELECT
        COALESCE(sum("approvedAmount") FILTER (WHERE "approvedAt" >= ${monthStart}), 0)::float8 AS "approvedMonth",
        COALESCE(sum("approvedAmount") FILTER (WHERE "approvedAt" IS NOT NULL), 0)::float8 AS "approvedAll",
        count(*) FILTER (WHERE "approvedAt" >= ${monthStart})::int AS "approvedMonthCount",
        count(*) FILTER (WHERE "approvedAt" IS NOT NULL)::int AS "approvedAllCount",
        COALESCE(sum("disbursedAmount") FILTER (WHERE "disbursedAt" >= ${monthStart}), 0)::float8 AS "disbursedMonth",
        COALESCE(sum("disbursedAmount") FILTER (WHERE "disbursedAt" IS NOT NULL), 0)::float8 AS "disbursedAll",
        count(*) FILTER (WHERE "disbursedAt" >= ${monthStart})::int AS "disbursedMonthCount",
        count(*) FILTER (WHERE "disbursedAt" IS NOT NULL)::int AS "disbursedAllCount"
      FROM "LoanApplication" WHERE "ownerId" = ${ownerId}`
    : db.$queryRaw<MoneyRow[]>`
      SELECT
        COALESCE(sum("approvedAmount") FILTER (WHERE "approvedAt" >= ${monthStart}), 0)::float8 AS "approvedMonth",
        COALESCE(sum("approvedAmount") FILTER (WHERE "approvedAt" IS NOT NULL), 0)::float8 AS "approvedAll",
        count(*) FILTER (WHERE "approvedAt" >= ${monthStart})::int AS "approvedMonthCount",
        count(*) FILTER (WHERE "approvedAt" IS NOT NULL)::int AS "approvedAllCount",
        COALESCE(sum("disbursedAmount") FILTER (WHERE "disbursedAt" >= ${monthStart}), 0)::float8 AS "disbursedMonth",
        COALESCE(sum("disbursedAmount") FILTER (WHERE "disbursedAt" IS NOT NULL), 0)::float8 AS "disbursedAll",
        count(*) FILTER (WHERE "disbursedAt" >= ${monthStart})::int AS "disbursedMonthCount",
        count(*) FILTER (WHERE "disbursedAt" IS NOT NULL)::int AS "disbursedAllCount"
      FROM "LoanApplication"`;
  const [row] = await sql;
  return row!;
}

export async function adminDashboard(actor: Actor) {
  assertAdmin(actor);
  const today = istDateKey();
  const now = new Date();
  const { start, end } = istDayRange(now);
  const monthStart = istMonthStart(today);
  const trendFrom = addDaysKey(today, -13);
  const trendRange = istRangeFromKeys(trendFrom, today);

  const staff = await db.user.findMany({ where: { role: "STAFF", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const ids = staff.map((s) => s.id);

  const [
    targetsToday, callsToday, interestedToday, openInterested, pendingFollowUps, overdueFollowUps,
    stages, money, unassigned, trend, trendTargets, conversions, recent,
  ] = await Promise.all([
    effectiveTargets(ids, today),
    db.$queryRaw<{ userId: string; calls: number; connected: number }[]>`
      SELECT "userId", count(*)::int AS calls, count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
      FROM "CallLog" WHERE "calledAt" >= ${start} AND "calledAt" < ${end} GROUP BY 1`,
    interestedByUser(start, end),
    db.lead.count({ where: { status: "INTERESTED" } }),
    db.followUp.count({ where: { status: "PENDING" } }),
    db.followUp.count({ where: { status: "PENDING", dueAt: { lt: now } } }),
    stageBreakdown(),
    moneyTotals(monthStart),
    db.lead.count({ where: { status: "NEW" } }),
    dailyCallCounts(trendRange.start, trendRange.end),
    effectiveTargetsForRange(ids, trendFrom, today),
    db.loanApplication.groupBy({ by: ["ownerId"], where: { createdAt: { gte: monthStart } }, _count: { _all: true } }),
    db.applicationStatusHistory.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true, fromStatus: true, toStatus: true, createdAt: true, note: true,
        changedBy: { select: { name: true } },
        application: { select: { id: true, applicationNo: true, leadId: true, requestedAmount: true, approvedAmount: true, lead: { select: { name: true } }, bank: { select: { name: true } } } },
      },
    }),
  ]);

  const callMap = new Map(callsToday.map((c) => [c.userId, c]));
  const convMap = new Map(conversions.map((c) => [c.ownerId, c._count._all]));
  const leaderboard = staff
    .map((s) => {
      const c = callMap.get(s.id);
      return {
        id: s.id,
        name: s.name,
        calls: c?.calls ?? 0,
        connected: c?.connected ?? 0,
        target: targetsToday.get(s.id) ?? 100,
        interested: interestedToday.get(s.id) ?? 0,
        conversionsMonth: convMap.get(s.id) ?? 0,
      };
    })
    .sort((a, b) => b.calls - a.calls || b.connected - a.connected || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, rank: i + 1 }));

  const totalCalls = callsToday.reduce((s, c) => s + c.calls, 0);
  const totalConnected = callsToday.reduce((s, c) => s + c.connected, 0);
  const totalTarget = [...targetsToday.values()].reduce((s, v) => s + v, 0);
  const trendMap = new Map(trend.map((t) => [t.day, t]));

  return {
    today,
    kpis: {
      callsToday: totalCalls,
      targetToday: totalTarget,
      connectedToday: totalConnected,
      interestedToday: [...interestedToday.values()].reduce((s, v) => s + v, 0),
      openInterested,
      pendingFollowUps,
      overdueFollowUps,
      unassigned,
      activeStaff: staff.length,
    },
    money,
    stages,
    trend: trendTargets.days.map((day, i) => ({
      day,
      calls: trendMap.get(day)?.calls ?? 0,
      connected: trendMap.get(day)?.connected ?? 0,
      target: trendTargets.totalByDay[i] ?? 0,
    })),
    leaderboard,
    recent: recent.map((r) => ({
      id: r.id,
      from: r.fromStatus,
      to: r.toStatus,
      at: r.createdAt.toISOString(),
      by: r.changedBy.name,
      note: r.note,
      applicationId: r.application.id,
      applicationNo: r.application.applicationNo,
      leadId: r.application.leadId,
      leadName: r.application.lead.name,
      bank: r.application.bank.name,
      amount: r.application.approvedAmount ?? r.application.requestedAmount,
    })),
  };
}

/** The signed-in staff member's own performance. Takes no user id: it can only ever read the actor's data. */
export async function myPerformance(actor: Actor) {
  if (actor.role !== "STAFF") throw new ForbiddenError("Performance is available to staff accounts.");
  const me = actor.id;
  const today = istDateKey();
  const { start, end } = istDayRange();
  const from = addDaysKey(today, -29);
  const range = istRangeFromKeys(from, today);
  const monthStart = istMonthStart(today);

  const [target, todayCalls, peers, daily, targets, outcomes, interested, applications, stages, money, interestedToday] = await Promise.all([
    effectiveTargets([me], today).then((m) => m.get(me) ?? 100),
    db.$queryRaw<{ calls: number; connected: number }[]>`
      SELECT count(*)::int AS calls, count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
      FROM "CallLog" WHERE "userId" = ${me} AND "calledAt" >= ${start} AND "calledAt" < ${end}`,
    db.$queryRaw<{ id: string; calls: number }[]>`
      SELECT u.id, count(c.id)::int AS calls FROM "User" u
      LEFT JOIN "CallLog" c ON c."userId" = u.id AND c."calledAt" >= ${start} AND c."calledAt" < ${end}
      WHERE u.role = 'STAFF' AND u."isActive" = true GROUP BY u.id`,
    dailyCallCounts(range.start, range.end, me),
    effectiveTargetsForRange([me], from, today),
    db.callLog.groupBy({ by: ["outcome"], where: { userId: me, calledAt: { gte: range.start, lt: range.end } }, _count: { _all: true } }),
    dailyInterested(range.start, range.end, me),
    dailyApplications(range.start, range.end, me),
    stageBreakdown(me),
    moneyTotals(monthStart, me),
    interestedByUser(start, end, me).then((m) => m.get(me) ?? 0),
  ]);

  const mine = todayCalls[0] ?? { calls: 0, connected: 0 };
  // Rank only — other people's numbers never leave the server.
  const rank = 1 + peers.filter((p) => p.id !== me && p.calls > mine.calls).length;
  const dayMap = new Map(daily.map((d) => [d.day, d]));
  const myTargets = targets.perUser.get(me) ?? targets.days.map(() => target);
  const series = eachDayKey(from, today).map((day, i) => ({
    day,
    calls: dayMap.get(day)?.calls ?? 0,
    connected: dayMap.get(day)?.connected ?? 0,
    target: myTargets[i] ?? target,
    interested: interested.get(day) ?? 0,
    applications: applications.get(day) ?? 0,
  }));
  const outcomeMap = new Map(outcomes.map((o) => [o.outcome as string, o._count._all]));
  const total30 = series.reduce((s, d) => s + d.calls, 0);
  const target30 = series.reduce((s, d) => s + d.target, 0);

  return {
    today: { calls: mine.calls, connected: mine.connected, target, interested: interestedToday },
    rank: { position: rank, of: Math.max(peers.length, 1) },
    series,
    totals: {
      calls: total30,
      connected: series.reduce((s, d) => s + d.connected, 0),
      target: target30,
      interested: series.reduce((s, d) => s + d.interested, 0),
      applications: series.reduce((s, d) => s + d.applications, 0),
      daysMet: series.filter((d) => d.calls >= d.target).length,
    },
    outcomes: OUTCOMES.map((o) => ({ outcome: o, label: OUTCOME_LABEL[o]!, count: outcomeMap.get(o) ?? 0 })),
    stages,
    money,
  };
}
