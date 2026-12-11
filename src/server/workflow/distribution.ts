import { AppError } from "../errors";

export type StaffLoad = { id: string; load: number };

/**
 * Splits leads equally among staff (counts differ by at most one). When the split is
 * uneven, the extra leads go to the staff members with the lightest current open load.
 * Leads are dealt round-robin so each person gets a similar mix.
 */
export function planDistribution(leadIds: string[], staff: StaffLoad[]): Map<string, string[]> {
  if (staff.length === 0) throw new AppError("There are no active staff to distribute to.");
  const plan = new Map<string, string[]>();
  const ordered = [...staff].sort((a, b) => a.load - b.load || a.id.localeCompare(b.id));
  for (const s of ordered) plan.set(s.id, []);
  leadIds.forEach((leadId, i) => {
    plan.get(ordered[i % ordered.length].id)!.push(leadId);
  });
  return plan;
}
