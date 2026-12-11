import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { assertAdmin, type Actor } from "@/server/policies";
import { effectiveTargetsForRange } from "@/server/services/targets";
import { addDaysKey, eachDayKey, istDateKey, istRangeFromKeys } from "@/server/time";
import { ReportQuerySchema, type ReportQuery } from "@/features/reports/schemas";
import { LOAN_TYPE_LABEL, OUTCOME_LABEL, OUTCOMES } from "@/lib/labels";

// ─────────────── Shared low-level aggregates (no auth — callers check) ───────────────

export type DailyCalls = { day: string; calls: number; connected: number };

/** Calls and connected calls per IST day in [start, end), optionally for one user. */
export async function dailyCallCounts(start: Date, end: Date, userId?: string): Promise<DailyCalls[]> {
  const who = userId ? Prisma.sql`AND "userId" = ${userId}` : Prisma.empty;
  return db.$queryRaw<DailyCalls[]>`
    SELECT to_char(date_trunc('day', "calledAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
           count(*)::int AS calls,
           count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
    FROM "CallLog"
    WHERE "calledAt" >= ${start} AND "calledAt" < ${end} ${who}
    GROUP BY 1 ORDER BY 1`;
}

/** Distinct leads each user moved to INTERESTED in [start, end) (from the lead status audit trail). */
export async function interestedByUser(start: Date, end: Date, userId?: string) {
  const who = userId ? Prisma.sql`AND "userId" = ${userId}` : Prisma.sql`AND "userId" IS NOT NULL`;
  const rows = await db.$queryRaw<{ userId: string; n: number }[]>`
    SELECT "userId", count(DISTINCT "entityId")::int AS n FROM "AuditLog"
    WHERE "entityType" = 'LEAD' AND action = 'LEAD_STATUS' AND "toValue" = 'INTERESTED'
      AND "createdAt" >= ${start} AND "createdAt" < ${end} ${who}
    GROUP BY 1`;
  return new Map(rows.map((r) => [r.userId, r.n]));
}

/** Interested leads per IST day in [start, end) for one user (or everyone). */
export async function dailyInterested(start: Date, end: Date, userId?: string) {
  const who = userId ? Prisma.sql`AND "userId" = ${userId}` : Prisma.empty;
  const rows = await db.$queryRaw<{ day: string; n: number }[]>`
    SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
           count(DISTINCT "entityId")::int AS n
    FROM "AuditLog"
    WHERE "entityType" = 'LEAD' AND action = 'LEAD_STATUS' AND "toValue" = 'INTERESTED'
      AND "createdAt" >= ${start} AND "createdAt" < ${end} ${who}
    GROUP BY 1`;
  return new Map(rows.map((r) => [r.day, r.n]));
}

/** Applications created per IST day in [start, end) for one owner (or everyone). */
export async function dailyApplications(start: Date, end: Date, ownerId?: string) {
  const who = ownerId ? Prisma.sql`AND "ownerId" = ${ownerId}` : Prisma.empty;
  const rows = await db.$queryRaw<{ day: string; n: number }[]>`
    SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
           count(*)::int AS n
    FROM "LoanApplication"
    WHERE "createdAt" >= ${start} AND "createdAt" < ${end} ${who}
    GROUP BY 1`;
  return new Map(rows.map((r) => [r.day, r.n]));
}

// ─────────────── Report sections (admin-only) ───────────────

function resolve(actor: Actor, raw: unknown) {
  assertAdmin(actor);
  const q = ReportQuerySchema.parse(raw);
  const { start, end } = istRangeFromKeys(q.from, q.to);
  const today = istDateKey();
  // Days that have actually happened (averages and targets never count future days).
  const lastElapsed = q.to > today ? today : q.to;
  const elapsedDays = q.from > today ? [] : eachDayKey(q.from, lastElapsed);
  return { q, start, end, today, elapsedDays };
}

/** Staff to report on: the selected one, or every active staff member plus anyone who made calls in the range. */
async function reportStaff(q: ReportQuery, start: Date, end: Date) {
  if (q.staffId) {
    return db.user.findMany({ where: { id: q.staffId, role: "STAFF" }, select: { id: true, name: true, isActive: true } });
  }
  return db.user.findMany({
    where: { role: "STAFF", OR: [{ isActive: true }, { callLogs: { some: { calledAt: { gte: start, lt: end } } } }] },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, isActive: true },
  });
}

export async function callsReport(actor: Actor, raw: ReportQuery) {
  const { q, start, end, elapsedDays } = resolve(actor, raw);
  const staff = await reportStaff(q, start, end);
  const targetIds = staff.filter((s) => s.isActive || q.staffId).map((s) => s.id);
  const [daily, outcomes, targets] = await Promise.all([
    dailyCallCounts(start, end, q.staffId),
    db.callLog.groupBy({
      by: ["outcome"],
      where: { calledAt: { gte: start, lt: end }, ...(q.staffId ? { userId: q.staffId } : {}) },
      _count: { _all: true },
    }),
    elapsedDays.length ? effectiveTargetsForRange(targetIds, elapsedDays[0]!, elapsedDays.at(-1)!) : null,
  ]);
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const targetByDay = new Map(targets ? targets.days.map((d, i) => [d, targets.totalByDay[i]!]) : []);
  const days = eachDayKey(q.from, q.to).map((day) => ({
    day,
    calls: byDay.get(day)?.calls ?? 0,
    connected: byDay.get(day)?.connected ?? 0,
    target: targetByDay.get(day) ?? null,
  }));
  const outcomeMap = new Map(outcomes.map((o) => [o.outcome as string, o._count._all]));
  const totalCalls = days.reduce((s, d) => s + d.calls, 0);
  const totalConnected = days.reduce((s, d) => s + d.connected, 0);
  const totalTarget = [...targetByDay.values()].reduce((s, v) => s + v, 0);
  return {
    days,
    outcomes: OUTCOMES.map((o) => ({ outcome: o, label: OUTCOME_LABEL[o]!, count: outcomeMap.get(o) ?? 0 })),
    totals: { calls: totalCalls, connected: totalConnected, target: totalTarget, elapsedDays: elapsedDays.length },
  };
}

export async function employeesReport(actor: Actor, raw: ReportQuery) {
  const { q, start, end, elapsedDays } = resolve(actor, raw);
  const staff = await reportStaff(q, start, end);
  const ids = staff.map((s) => s.id);
  const [calls, interested, apps, targets] = await Promise.all([
    ids.length
      ? db.$queryRaw<{ userId: string; calls: number; connected: number }[]>`
        SELECT "userId", count(*)::int AS calls, count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
        FROM "CallLog" WHERE "calledAt" >= ${start} AND "calledAt" < ${end} AND "userId" IN (${Prisma.join(ids)})
        GROUP BY 1`
      : Promise.resolve([]),
    interestedByUser(start, end, q.staffId),
    db.loanApplication.groupBy({ by: ["ownerId"], where: { createdAt: { gte: start, lt: end }, ownerId: { in: ids } }, _count: { _all: true } }),
    elapsedDays.length ? effectiveTargetsForRange(ids, elapsedDays[0]!, elapsedDays.at(-1)!) : null,
  ]);
  const callMap = new Map(calls.map((c) => [c.userId, c]));
  const appMap = new Map(apps.map((a) => [a.ownerId, a._count._all]));
  const n = elapsedDays.length;
  const rows = staff.map((s) => {
    const c = callMap.get(s.id);
    const totalTarget = targets?.perUser.get(s.id)?.reduce((a, b) => a + b, 0) ?? 0;
    const callsN = c?.calls ?? 0;
    const connected = c?.connected ?? 0;
    return {
      id: s.id,
      name: s.name,
      isActive: s.isActive,
      calls: callsN,
      connected,
      connectRate: callsN ? Math.round((connected / callsN) * 1000) / 10 : 0,
      interested: interested.get(s.id) ?? 0,
      applications: appMap.get(s.id) ?? 0,
      avgPerDay: n ? Math.round((callsN / n) * 10) / 10 : 0,
      avgTarget: n ? Math.round((totalTarget / n) * 10) / 10 : 0,
      achievement: totalTarget ? Math.round((callsN / totalTarget) * 100) : 0,
    };
  });
  rows.sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name));
  return { rows, elapsedDays: n };
}

export const FUNNEL_STEPS = [
  { key: "assigned", label: "Leads assigned", definition: "Distinct leads assigned (or reassigned) in the range — the cohort." },
  { key: "contacted", label: "Contacted", definition: "Cohort leads with at least one connected call." },
  { key: "interested", label: "Interested", definition: "Cohort leads that were marked interested or converted." },
  { key: "applications", label: "Applications", definition: "Cohort leads with a loan application." },
  { key: "submitted", label: "Submitted to bank", definition: "Cohort leads whose application was submitted to a bank." },
  { key: "approved", label: "Approved", definition: "Cohort leads whose application was approved." },
  { key: "disbursed", label: "Disbursed", definition: "Cohort leads whose loan was disbursed." },
] as const;

/**
 * Cohort funnel: leads assigned in the range (to the selected employee, if any), followed
 * through every later stage up to now. Each step is a subset of the one before.
 */
export async function funnelReport(actor: Actor, raw: ReportQuery) {
  const { q, start, end } = resolve(actor, raw);
  const who = q.staffId ? Prisma.sql`AND "assignedToId" = ${q.staffId}` : Prisma.empty;
  const [row] = await db.$queryRaw<Record<(typeof FUNNEL_STEPS)[number]["key"], number>[]>`
    WITH cohort AS (
      SELECT DISTINCT "leadId" AS id FROM "LeadAssignment"
      WHERE "createdAt" >= ${start} AND "createdAt" < ${end} ${who}
    ),
    flags AS (
      SELECT c.id,
        EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."entityType" = 'LEAD' AND a."entityId" = c.id
                AND a.action = 'LEAD_STATUS' AND a."toValue" IN ('INTERESTED', 'CONVERTED')) AS interested,
        EXISTS (SELECT 1 FROM "CallLog" l WHERE l."leadId" = c.id AND l.outcome = 'CONNECTED') AS connected,
        EXISTS (SELECT 1 FROM "LoanApplication" p WHERE p."leadId" = c.id) AS app,
        EXISTS (SELECT 1 FROM "LoanApplication" p WHERE p."leadId" = c.id AND p."submittedAt" IS NOT NULL) AS submitted,
        EXISTS (SELECT 1 FROM "LoanApplication" p WHERE p."leadId" = c.id AND p."approvedAt" IS NOT NULL) AS approved,
        EXISTS (SELECT 1 FROM "LoanApplication" p WHERE p."leadId" = c.id AND p."disbursedAt" IS NOT NULL) AS disbursed
      FROM cohort c
    )
    SELECT count(*)::int AS assigned,
      count(*) FILTER (WHERE connected OR interested OR app)::int AS contacted,
      count(*) FILTER (WHERE interested OR app)::int AS interested,
      count(*) FILTER (WHERE app)::int AS applications,
      count(*) FILTER (WHERE submitted)::int AS submitted,
      count(*) FILTER (WHERE approved)::int AS approved,
      count(*) FILTER (WHERE disbursed)::int AS disbursed
    FROM flags`;
  const first = row?.assigned ?? 0;
  return FUNNEL_STEPS.map((s, i) => {
    const count = row?.[s.key] ?? 0;
    const prev = i === 0 ? null : (row?.[FUNNEL_STEPS[i - 1]!.key] ?? 0);
    return {
      key: s.key,
      label: s.label,
      definition: s.definition,
      count,
      fromPrev: prev === null ? null : prev ? Math.round((count / prev) * 1000) / 10 : 0,
      ofTotal: first ? Math.round((count / first) * 1000) / 10 : 0,
    };
  });
}

type ResultRow = {
  id: string; name: string; bank: string | null; loanType: string | null;
  applications: number; approved: number; approvedAmount: number; rejected: number;
  disbursed: number; disbursedAmount: number; requestedAmount: number;
};

function withRates(rows: ResultRow[]) {
  return rows.map((r) => ({
    ...r,
    loanTypeLabel: r.loanType ? (LOAN_TYPE_LABEL[r.loanType] ?? r.loanType) : null,
    approvalRate: r.approved + r.rejected ? Math.round((r.approved / (r.approved + r.rejected)) * 1000) / 10 : null,
  }));
}

/** Applications created in the range, grouped by bank. Approval rate = approved ÷ (approved + rejected). */
export async function banksReport(actor: Actor, raw: ReportQuery) {
  const { q, start, end } = resolve(actor, raw);
  const who = q.staffId ? Prisma.sql`AND a."ownerId" = ${q.staffId}` : Prisma.empty;
  const rows = await db.$queryRaw<ResultRow[]>`
    SELECT b.id, b.name, NULL::text AS bank, NULL::text AS "loanType",
      count(a.id)::int AS applications,
      count(a.id) FILTER (WHERE a."approvedAt" IS NOT NULL)::int AS approved,
      COALESCE(sum(a."approvedAmount") FILTER (WHERE a."approvedAt" IS NOT NULL), 0)::float8 AS "approvedAmount",
      count(a.id) FILTER (WHERE a."rejectedAt" IS NOT NULL OR a.status = 'REJECTED')::int AS rejected,
      count(a.id) FILTER (WHERE a."disbursedAt" IS NOT NULL)::int AS disbursed,
      COALESCE(sum(a."disbursedAmount") FILTER (WHERE a."disbursedAt" IS NOT NULL), 0)::float8 AS "disbursedAmount",
      COALESCE(sum(a."requestedAmount"), 0)::float8 AS "requestedAmount"
    FROM "Bank" b
    LEFT JOIN "LoanApplication" a ON a."bankId" = b.id AND a."createdAt" >= ${start} AND a."createdAt" < ${end} ${who}
    GROUP BY b.id, b.name
    HAVING count(a.id) > 0 OR bool_or(b."isActive")
    ORDER BY applications DESC, b.name ASC`;
  return withRates(rows);
}

/** Applications created in the range, grouped by loan scheme. */
export async function schemesReport(actor: Actor, raw: ReportQuery) {
  const { q, start, end } = resolve(actor, raw);
  const who = q.staffId ? Prisma.sql`AND a."ownerId" = ${q.staffId}` : Prisma.empty;
  const rows = await db.$queryRaw<ResultRow[]>`
    SELECT s.id, s.name, b.name AS bank, s."loanType"::text AS "loanType",
      count(a.id)::int AS applications,
      count(a.id) FILTER (WHERE a."approvedAt" IS NOT NULL)::int AS approved,
      COALESCE(sum(a."approvedAmount") FILTER (WHERE a."approvedAt" IS NOT NULL), 0)::float8 AS "approvedAmount",
      count(a.id) FILTER (WHERE a."rejectedAt" IS NOT NULL OR a.status = 'REJECTED')::int AS rejected,
      count(a.id) FILTER (WHERE a."disbursedAt" IS NOT NULL)::int AS disbursed,
      COALESCE(sum(a."disbursedAmount") FILTER (WHERE a."disbursedAt" IS NOT NULL), 0)::float8 AS "disbursedAmount",
      COALESCE(sum(a."requestedAmount"), 0)::float8 AS "requestedAmount"
    FROM "LoanScheme" s
    JOIN "Bank" b ON b.id = s."bankId"
    LEFT JOIN "LoanApplication" a ON a."schemeId" = s.id AND a."createdAt" >= ${start} AND a."createdAt" < ${end} ${who}
    GROUP BY s.id, s.name, b.name, s."loanType"
    HAVING count(a.id) > 0 OR bool_or(s."isActive")
    ORDER BY applications DESC, b.name ASC, s.name ASC`;
  return withRates(rows);
}

/** Default range for reports: the last 30 IST days including today. */
export function defaultReportRange() {
  const to = istDateKey();
  return { from: addDaysKey(to, -29), to };
}

// ─────────────── CSV export (same functions as the page) ───────────────

const r1 = (v: number | null) => (v === null ? "" : String(v));

export async function reportCsv(actor: Actor, type: "calls" | "employees" | "funnel" | "banks" | "schemes", raw: ReportQuery) {
  const q = ReportQuerySchema.parse(raw);
  const staffName = q.staffId ? (await db.user.findUnique({ where: { id: q.staffId }, select: { name: true } }))?.name : undefined;
  const slug = staffName ? `-${staffName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` : "";
  const filename = `report-${type}-${q.from}-to-${q.to}${slug}.csv`;
  let rows: (string | number)[][];
  switch (type) {
    case "calls": {
      const r = await callsReport(actor, q);
      rows = [
        ["Date", "Calls", "Connected", "Connect rate %", "Target"],
        ...r.days.map((d) => [d.day, d.calls, d.connected, d.calls ? Math.round((d.connected / d.calls) * 1000) / 10 : 0, d.target ?? ""]),
        [],
        ["Outcome", "Calls", "Share %"],
        ...r.outcomes.map((o) => [o.label, o.count, r.totals.calls ? Math.round((o.count / r.totals.calls) * 1000) / 10 : 0]),
      ];
      break;
    }
    case "employees": {
      const r = await employeesReport(actor, q);
      rows = [
        ["Employee", "Status", "Calls", "Connected", "Connect rate %", "Interested", "Applications", "Avg calls/day", "Avg target/day", "Achievement %"],
        ...r.rows.map((e) => [e.name, e.isActive ? "Active" : "Inactive", e.calls, e.connected, e.connectRate, e.interested, e.applications, e.avgPerDay, e.avgTarget, e.achievement]),
      ];
      break;
    }
    case "funnel": {
      const r = await funnelReport(actor, q);
      rows = [
        ["Step", "Leads", "Conversion from previous %", "Of assigned %", "Definition"],
        ...r.map((s) => [s.label, s.count, r1(s.fromPrev), s.ofTotal, s.definition]),
      ];
      break;
    }
    case "banks":
    case "schemes": {
      const r = type === "banks" ? await banksReport(actor, q) : await schemesReport(actor, q);
      const head = type === "banks" ? ["Bank"] : ["Scheme", "Bank", "Loan type"];
      rows = [
        [...head, "Applications", "Approved", "Approved amount (INR)", "Rejected", "Approval rate %", "Disbursed", "Disbursed amount (INR)", "Requested amount (INR)"],
        ...r.map((b) => [
          ...(type === "banks" ? [b.name] : [b.name, b.bank ?? "", b.loanTypeLabel ?? ""]),
          b.applications, b.approved, b.approvedAmount, b.rejected, r1(b.approvalRate), b.disbursed, b.disbursedAmount, b.requestedAmount,
        ]),
      ];
      break;
    }
  }
  return { filename, rows };
}

