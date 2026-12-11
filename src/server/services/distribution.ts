import "server-only";
import type { AssignmentMethod, LeadStatus } from "@prisma/client";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { assertAdmin, type Actor } from "@/server/policies";
import { planDistribution } from "@/server/workflow/distribution";
import { ASSIGNABLE_LEAD_STATUSES, assertLeadTransition } from "@/server/workflow/lead";
import { OPEN_APPLICATION_STATUSES } from "@/server/workflow/application";
import { istDayRange } from "@/server/time";

const OPEN_LOAD_STATUSES: LeadStatus[] = ["ASSIGNED", "CONTACTED", "INTERESTED", "FOLLOW_UP"];
const MAX_BATCH = 5000;

/** Current open workload per active staff member. */
export async function staffLoads(staffIds?: string[]) {
  const staff = await db.user.findMany({
    where: { role: "STAFF", isActive: true, ...(staffIds?.length ? { id: { in: staffIds } } : {}) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const loads = await db.lead.groupBy({
    by: ["assignedToId"],
    where: { assignedToId: { in: staff.map((s) => s.id) }, status: { in: OPEN_LOAD_STATUSES } },
    _count: { _all: true },
  });
  const map = new Map(loads.map((l) => [l.assignedToId, l._count._all]));
  return staff.map((s) => ({ ...s, load: map.get(s.id) ?? 0 }));
}

export async function distributionOverview(actor: Actor) {
  assertAdmin(actor);
  const { start, end } = istDayRange();
  const [unassigned, staff, unworked, assignedToday, callsToday, inactiveHolding] = await Promise.all([
    db.lead.count({ where: { status: "NEW" } }),
    db.user.findMany({ where: { role: "STAFF" }, select: { id: true, name: true, isActive: true, defaultDailyTarget: true }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    db.lead.groupBy({ by: ["assignedToId"], where: { status: "ASSIGNED", callCount: 0 }, _count: { _all: true } }),
    db.leadAssignment.groupBy({ by: ["assignedToId"], where: { createdAt: { gte: start, lt: end } }, _count: { _all: true } }),
    db.callLog.groupBy({ by: ["userId"], where: { calledAt: { gte: start, lt: end } }, _count: { _all: true } }),
    db.lead.groupBy({ by: ["assignedToId"], where: { assignedTo: { isActive: false }, status: { in: OPEN_LOAD_STATUSES } }, _count: { _all: true } }),
  ]);
  const loads = await db.lead.groupBy({
    by: ["assignedToId"], where: { assignedToId: { not: null }, status: { in: OPEN_LOAD_STATUSES } }, _count: { _all: true },
  });
  const m = <T extends { _count: { _all: number } }>(rows: T[], key: (r: T) => string | null) => new Map(rows.map((r) => [key(r), r._count._all]));
  const loadMap = m(loads, (r) => r.assignedToId);
  const unworkedMap = m(unworked, (r) => r.assignedToId);
  const todayMap = m(assignedToday, (r) => r.assignedToId);
  const callMap = m(callsToday, (r) => r.userId);
  return {
    unassigned,
    inactiveHoldingLeads: inactiveHolding.reduce((s, r) => s + r._count._all, 0),
    staff: staff.map((s) => ({
      ...s,
      openLoad: loadMap.get(s.id) ?? 0,
      unworked: unworkedMap.get(s.id) ?? 0,
      assignedToday: todayMap.get(s.id) ?? 0,
      callsToday: callMap.get(s.id) ?? 0,
    })),
  };
}

/**
 * Core assignment primitive used by manual assign, auto-distribution and reassignment.
 * NEW leads move to ASSIGNED (validated transition); already-assigned leads keep their status.
 * Every change writes a LeadAssignment row and an audit entry; open applications follow the lead.
 */
async function applyPlan(actor: Actor, plan: Map<string, string[]>, method: AssignmentMethod, allowedStatuses: LeadStatus[]) {
  const allLeadIds = [...plan.values()].flat();
  if (allLeadIds.length === 0) throw new AppError("No leads to assign.");
  if (allLeadIds.length > MAX_BATCH) throw new AppError(`Assign at most ${MAX_BATCH} leads at once.`);

  const leads = await db.lead.findMany({ where: { id: { in: allLeadIds } }, select: { id: true, status: true, assignedToId: true } });
  const byId = new Map(leads.map((l) => [l.id, l]));
  const skipped: string[] = [];
  const now = new Date();

  await db.$transaction(async (tx) => {
    for (const [staffId, ids] of plan) {
      const eligible = ids.filter((id) => {
        const l = byId.get(id);
        const ok = l && allowedStatuses.includes(l.status) && l.assignedToId !== staffId;
        if (!ok) skipped.push(id);
        return ok;
      });
      if (eligible.length === 0) continue;
      const fresh = eligible.filter((id) => byId.get(id)!.status === "NEW");
      const moving = eligible.filter((id) => byId.get(id)!.status !== "NEW");
      if (fresh.length) assertLeadTransition("NEW", "ASSIGNED");

      if (fresh.length) {
        await tx.lead.updateMany({ where: { id: { in: fresh }, status: "NEW" }, data: { status: "ASSIGNED", assignedToId: staffId, assignedAt: now } });
      }
      if (moving.length) {
        await tx.lead.updateMany({ where: { id: { in: moving }, status: { in: allowedStatuses } }, data: { assignedToId: staffId, assignedAt: now } });
        // Open applications and pending follow-ups move with the lead.
        await tx.loanApplication.updateMany({ where: { leadId: { in: moving }, status: { in: OPEN_APPLICATION_STATUSES } }, data: { ownerId: staffId } });
        await tx.followUp.updateMany({ where: { leadId: { in: moving }, status: "PENDING" }, data: { userId: staffId } });
      }
      await tx.leadAssignment.createMany({
        data: eligible.map((id) => ({ leadId: id, assignedToId: staffId, assignedById: actor.id, previousAssigneeId: byId.get(id)!.assignedToId, method, createdAt: now })),
      });
      await tx.auditLog.createMany({
        data: eligible.map((id) => {
          const l = byId.get(id)!;
          return l.status === "NEW"
            ? { userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: id, fromValue: "NEW", toValue: "ASSIGNED", metadata: { method, to: staffId } }
            : { userId: actor.id, action: "LEAD_REASSIGNED", entityType: "LEAD", entityId: id, fromValue: l.assignedToId, toValue: staffId, metadata: { method } };
        }),
      });
    }
  }, { timeout: 60_000 });

  return { assigned: allLeadIds.length - skipped.length, skipped: skipped.length };
}

/** Admin picks leads and one staff member. */
export async function assignLeadsManually(actor: Actor, leadIds: string[], staffId: string) {
  assertAdmin(actor);
  const staff = await db.user.findFirst({ where: { id: staffId, role: "STAFF", isActive: true }, select: { id: true } });
  if (!staff) throw new AppError("Choose an active staff member.");
  return applyPlan(actor, new Map([[staffId, [...new Set(leadIds)]]]), "MANUAL", ASSIGNABLE_LEAD_STATUSES);
}

/** Splits unassigned (NEW) leads equally among active staff. */
export async function autoDistribute(actor: Actor, opts: { count?: number; staffIds?: string[]; leadIds?: string[] }) {
  assertAdmin(actor);
  const staff = await staffLoads(opts.staffIds);
  if (staff.length === 0) throw new AppError("There are no active staff to distribute to.");
  const leads = await db.lead.findMany({
    where: { status: "NEW", ...(opts.leadIds?.length ? { id: { in: opts.leadIds } } : {}) },
    orderBy: { createdAt: "asc" },
    take: Math.min(MAX_BATCH, opts.count && opts.count > 0 ? opts.count : MAX_BATCH),
    select: { id: true },
  });
  if (leads.length === 0) throw new AppError("There are no unassigned leads.");
  const plan = planDistribution(leads.map((l) => l.id), staff);
  const res = await applyPlan(actor, plan, "AUTO", ["NEW"]);
  return { ...res, staffCount: staff.length, perStaff: Math.floor(leads.length / staff.length) };
}

/** Preview of how many leads each staff member would receive. */
export async function previewDistribution(actor: Actor, opts: { count?: number; staffIds?: string[] }) {
  assertAdmin(actor);
  const staff = await staffLoads(opts.staffIds);
  const available = await db.lead.count({ where: { status: "NEW" } });
  const n = Math.min(available, opts.count && opts.count > 0 ? opts.count : available, MAX_BATCH);
  if (staff.length === 0) return { total: n, rows: [] };
  const plan = planDistribution(Array.from({ length: n }, (_, i) => String(i)), staff);
  return { total: n, rows: staff.map((s) => ({ id: s.id, name: s.name, load: s.load, receives: plan.get(s.id)?.length ?? 0 })) };
}

/**
 * Moves leads that have not been called yet (status ASSIGNED, zero calls) away from the given
 * staff (e.g. absent or deactivated) and spreads them equally across the target staff.
 */
export async function reassignUnworked(actor: Actor, opts: { fromStaffIds: string[]; toStaffIds?: string[]; olderThanHours?: number }) {
  assertAdmin(actor);
  if (!opts.fromStaffIds.length) throw new AppError("Pick whose unworked leads to move.");
  const targets = (await staffLoads(opts.toStaffIds)).filter((s) => !opts.fromStaffIds.includes(s.id));
  if (targets.length === 0) throw new AppError("Pick at least one other active staff member to receive the leads.");
  const cutoff = opts.olderThanHours ? new Date(Date.now() - opts.olderThanHours * 3600_000) : undefined;
  const leads = await db.lead.findMany({
    where: { assignedToId: { in: opts.fromStaffIds }, status: "ASSIGNED", callCount: 0, ...(cutoff ? { assignedAt: { lt: cutoff } } : {}) },
    orderBy: { assignedAt: "asc" },
    take: MAX_BATCH,
    select: { id: true },
  });
  if (leads.length === 0) throw new AppError("There are no unworked leads to move.");
  const plan = planDistribution(leads.map((l) => l.id), targets);
  return applyPlan(actor, plan, "REASSIGN", ["ASSIGNED"]);
}
