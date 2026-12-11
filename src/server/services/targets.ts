import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit, auditMany } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertAdmin, type Actor } from "@/server/policies";
import { effectiveTargets } from "@/server/services/targets-core";
import { addDaysKey, eachDayKey, istDateKey, istDateValue, istRangeFromKey, istRangeFromKeys } from "@/server/time";
import {
  BulkDefaultSchema, ClearDateTargetSchema, SetDateTargetSchema, SetDefaultTargetSchema, dateKeySchema,
} from "@/features/targets/schemas";

/**
 * Effective targets for every (user, IST day) in an inclusive range. Same rule as
 * targets-core `effectiveTargets` (DailyTarget override for that date, else the user's
 * defaultDailyTarget), batched into two queries instead of one per day.
 */
export async function effectiveTargetsForRange(userIds: string[], fromKey: string, toKey: string) {
  const days = eachDayKey(fromKey, toKey);
  const perUser = new Map<string, number[]>();
  if (userIds.length === 0 || days.length === 0) return { days, perUser, totalByDay: days.map(() => 0) };
  const [users, overrides] = await Promise.all([
    db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, defaultDailyTarget: true } }),
    db.dailyTarget.findMany({
      where: { userId: { in: userIds }, date: { gte: istDateValue(fromKey), lte: istDateValue(toKey) } },
      select: { userId: true, date: true, target: true },
    }),
  ]);
  const index = new Map(days.map((d, i) => [d, i]));
  for (const u of users) perUser.set(u.id, days.map(() => u.defaultDailyTarget));
  for (const o of overrides) {
    const i = index.get(o.date.toISOString().slice(0, 10));
    const row = perUser.get(o.userId);
    if (i !== undefined && row) row[i] = o.target;
  }
  const totalByDay = days.map((_, i) => [...perUser.values()].reduce((s, row) => s + row[i]!, 0));
  return { days, perUser, totalByDay };
}

async function findStaff(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, defaultDailyTarget: true, name: true } });
  if (!user) throw new NotFoundError("Employee not found.");
  if (user.role !== "STAFF") throw new AppError("Targets apply to staff accounts only.");
  return user;
}

/** Keeps date overrides within a sensible window (one year back, one year ahead). */
function assertEditableDate(key: string) {
  const today = istDateKey();
  if (key < addDaysKey(today, -366) || key > addDaysKey(today, 366)) {
    throw new AppError("Pick a date within one year of today.");
  }
}

export async function setDefaultTarget(actor: Actor, userId: string, target: number) {
  assertAdmin(actor);
  const input = SetDefaultTargetSchema.parse({ userId, target });
  const user = await findStaff(input.userId);
  if (user.defaultDailyTarget === input.target) return;
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { defaultDailyTarget: input.target } });
    await audit(tx, {
      userId: actor.id, action: "TARGET_DEFAULT_SET", entityType: "TARGET", entityId: user.id,
      fromValue: String(user.defaultDailyTarget), toValue: String(input.target),
    });
  });
}

export async function setDateTarget(actor: Actor, userId: string, dateKey: string, target: number) {
  assertAdmin(actor);
  const input = SetDateTargetSchema.parse({ userId, date: dateKey, target });
  assertEditableDate(input.date);
  const user = await findStaff(input.userId);
  const date = istDateValue(input.date);
  await db.$transaction(async (tx) => {
    const prev = await tx.dailyTarget.findUnique({ where: { userId_date: { userId: user.id, date } }, select: { target: true } });
    await tx.dailyTarget.upsert({
      where: { userId_date: { userId: user.id, date } },
      create: { userId: user.id, date, target: input.target },
      update: { target: input.target },
    });
    await audit(tx, {
      userId: actor.id, action: "TARGET_DATE_SET", entityType: "TARGET", entityId: user.id,
      fromValue: String(prev?.target ?? user.defaultDailyTarget), toValue: String(input.target),
      metadata: { date: input.date, hadOverride: Boolean(prev) },
    });
  });
}

export async function clearDateTarget(actor: Actor, userId: string, dateKey: string) {
  assertAdmin(actor);
  const input = ClearDateTargetSchema.parse({ userId, date: dateKey });
  const user = await findStaff(input.userId);
  const date = istDateValue(input.date);
  const prev = await db.dailyTarget.findUnique({ where: { userId_date: { userId: user.id, date } }, select: { id: true, target: true } });
  if (!prev) throw new AppError("There is no override for that date.");
  await db.$transaction(async (tx) => {
    await tx.dailyTarget.delete({ where: { id: prev.id } });
    await audit(tx, {
      userId: actor.id, action: "TARGET_DATE_CLEARED", entityType: "TARGET", entityId: user.id,
      fromValue: String(prev.target), toValue: String(user.defaultDailyTarget), metadata: { date: input.date },
    });
  });
}

/** Sets the default daily target of every active staff member. Date overrides are kept. */
export async function bulkSetDefault(actor: Actor, target: number) {
  assertAdmin(actor);
  const input = BulkDefaultSchema.parse({ target });
  const staff = await db.user.findMany({ where: { role: "STAFF", isActive: true }, select: { id: true, defaultDailyTarget: true } });
  const changed = staff.filter((s) => s.defaultDailyTarget !== input.target);
  if (changed.length === 0) return { updated: 0 };
  await db.$transaction(async (tx) => {
    await tx.user.updateMany({ where: { id: { in: changed.map((s) => s.id) } }, data: { defaultDailyTarget: input.target } });
    await auditMany(tx, changed.map((s) => ({
      userId: actor.id, action: "TARGET_DEFAULT_BULK", entityType: "TARGET" as const, entityId: s.id,
      fromValue: String(s.defaultDailyTarget), toValue: String(input.target),
    })));
  });
  return { updated: changed.length };
}

type DayRow = { userId: string; day: string; calls: number; connected: number };

/**
 * Targets & performance page: per active staff member for one IST date (target, calls,
 * connected, interested, achievement) plus a calls-per-day history for the last `days` days.
 */
export async function targetsOverview(actor: Actor, rawDate: string | undefined, rawDays: number) {
  assertAdmin(actor);
  const today = istDateKey();
  const parsed = dateKeySchema.safeParse(rawDate);
  let date = parsed.success ? parsed.data : today;
  if (date < addDaysKey(today, -366) || date > addDaysKey(today, 366)) date = today;
  const days = rawDays === 30 ? 30 : 7;
  const histTo = date > today ? today : date;
  const histFrom = addDaysKey(histTo, -(days - 1));

  const staff = await db.user.findMany({
    where: { role: "STAFF", isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, defaultDailyTarget: true },
  });
  const ids = staff.map((s) => s.id);
  const { start, end } = istRangeFromKey(date);
  const hist = istRangeFromKeys(histFrom, histTo);

  const [effective, overrides, dayCalls, interested, history, histTargets] = await Promise.all([
    effectiveTargets(ids, date),
    db.dailyTarget.findMany({ where: { userId: { in: ids }, date: istDateValue(date) }, select: { userId: true, target: true } }),
    db.$queryRaw<{ userId: string; calls: number; connected: number }[]>`
      SELECT "userId", count(*)::int AS calls, count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
      FROM "CallLog" WHERE "calledAt" >= ${start} AND "calledAt" < ${end} GROUP BY 1`,
    db.$queryRaw<{ userId: string; n: number }[]>`
      SELECT "userId", count(DISTINCT "entityId")::int AS n FROM "AuditLog"
      WHERE "entityType" = 'LEAD' AND action = 'LEAD_STATUS' AND "toValue" = 'INTERESTED'
        AND "createdAt" >= ${start} AND "createdAt" < ${end} AND "userId" IS NOT NULL GROUP BY 1`,
    ids.length
      ? db.$queryRaw<DayRow[]>`
      SELECT "userId", to_char(date_trunc('day', "calledAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS day,
             count(*)::int AS calls, count(*) FILTER (WHERE outcome = 'CONNECTED')::int AS connected
      FROM "CallLog" WHERE "calledAt" >= ${hist.start} AND "calledAt" < ${hist.end} AND "userId" IN (${Prisma.join(ids)})
      GROUP BY 1, 2`
      : Promise.resolve([] as DayRow[]),
    effectiveTargetsForRange(ids, histFrom, histTo),
  ]);

  const overrideMap = new Map(overrides.map((o) => [o.userId, o.target]));
  const callMap = new Map(dayCalls.map((c) => [c.userId, c]));
  const intMap = new Map(interested.map((r) => [r.userId, r.n]));
  const dayIdx = new Map(histTargets.days.map((d, i) => [d, i]));
  const histCalls = new Map<string, number[]>(ids.map((id) => [id, histTargets.days.map(() => 0)]));
  for (const r of history) {
    const i = dayIdx.get(r.day);
    if (i !== undefined) histCalls.get(r.userId)![i] = r.calls;
  }

  const rows = staff.map((s) => {
    const target = effective.get(s.id) ?? s.defaultDailyTarget;
    const c = callMap.get(s.id);
    const calls = c?.calls ?? 0;
    const series = histCalls.get(s.id)!;
    const targets = histTargets.perUser.get(s.id) ?? series.map(() => s.defaultDailyTarget);
    const totalCalls = series.reduce((a, b) => a + b, 0);
    const totalTarget = targets.reduce((a, b) => a + b, 0);
    return {
      id: s.id,
      name: s.name,
      email: s.email,
      defaultTarget: s.defaultDailyTarget,
      override: overrideMap.get(s.id) ?? null,
      target,
      calls,
      connected: c?.connected ?? 0,
      interested: intMap.get(s.id) ?? 0,
      achievement: target > 0 ? Math.round((calls / target) * 100) : 0,
      history: {
        calls: series,
        targets,
        avgCalls: series.length ? Math.round(totalCalls / series.length) : 0,
        achievement: totalTarget > 0 ? Math.round((totalCalls / totalTarget) * 100) : 0,
        daysMet: series.filter((v, i) => v >= targets[i]!).length,
      },
    };
  });

  const totals = rows.reduce(
    (t, r) => ({ target: t.target + r.target, calls: t.calls + r.calls, connected: t.connected + r.connected, interested: t.interested + r.interested }),
    { target: 0, calls: 0, connected: 0, interested: 0 },
  );
  return { date, today, days, histFrom, histTo, historyDays: histTargets.days, rows, totals, overridesCount: overrides.length };
}
