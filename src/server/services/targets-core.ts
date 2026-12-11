import "server-only";
import { db } from "@/server/db";
import { istDateKey, istDateValue } from "@/server/time";

/**
 * Effective daily call target per user for an IST date: the DailyTarget override for that
 * date if one exists, otherwise the user's defaultDailyTarget (100 unless edited).
 */
export async function effectiveTargets(userIds: string[], dateKey: string = istDateKey()): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const [users, overrides] = await Promise.all([
    db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, defaultDailyTarget: true } }),
    db.dailyTarget.findMany({ where: { userId: { in: userIds }, date: istDateValue(dateKey) }, select: { userId: true, target: true } }),
  ]);
  const map = new Map(users.map((u) => [u.id, u.defaultDailyTarget]));
  for (const o of overrides) map.set(o.userId, o.target);
  return map;
}

export async function effectiveTarget(userId: string, dateKey: string = istDateKey()): Promise<number> {
  return (await effectiveTargets([userId], dateKey)).get(userId) ?? 100;
}
