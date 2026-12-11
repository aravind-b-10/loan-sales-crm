import "server-only";
import type { LeadStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/server/db";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { isAdmin, type Actor } from "@/server/policies";
import { CALL_OUTCOMES, DISPOSITIONS, leadStatusPathForCall } from "@/server/workflow/lead";
import { istDayRange } from "@/server/time";
import { effectiveTarget } from "@/server/services/targets-core";
import { parseFollowUpDue } from "@/server/services/followups";
import { buildLeadWhere } from "@/server/services/leads";

/** Statuses a staff member still calls. CLOSED / CONVERTED / NOT_INTERESTED (and unassigned NEW) are out. */
const CALLABLE_STATUSES: LeadStatus[] = ["ASSIGNED", "CONTACTED", "INTERESTED", "FOLLOW_UP"];
const RETRY_AFTER_MS = 2 * 60 * 60 * 1000;
const MAX_EXCLUDE = 300;

function assertCaller(actor: Actor) {
  if (isAdmin(actor)) throw new ForbiddenError("Calls are logged by the staff member the lead is assigned to.");
}

// ───────────────────────── Logging a call ─────────────────────────

export const LogCallSchema = z
  .object({
    leadId: z.string().min(1).max(64),
    outcome: z.enum(CALL_OUTCOMES, { error: "Pick a call outcome." }),
    disposition: z.enum(DISPOSITIONS).nullish(),
    remarks: z.string().trim().max(2000, "Remarks are too long (2000 characters max).").optional(),
    durationSec: z.coerce.number().int().min(0).max(4 * 3600).nullish(),
    followUpAt: z.string().trim().max(32).nullish(),
    followUpNote: z.string().trim().max(500, "Follow-up note is too long.").nullish(),
  })
  .transform((v) => ({
    ...v,
    // Dispositions only mean something when the customer actually picked up.
    disposition: v.outcome === "CONNECTED" ? v.disposition ?? null : null,
    remarks: v.remarks || null,
    followUpAt: v.followUpAt || null,
    followUpNote: v.followUpNote || null,
  }));
export type LogCallInput = z.input<typeof LogCallSchema>;

/**
 * Logs a call on a lead assigned to the actor and moves the lead through the status path
 * dictated by leadStatusPathForCall — all in one transaction, every hop audited.
 * Returns the next lead to call so the UI can move straight on.
 */
export async function logCall(actor: Actor, raw: LogCallInput, opts: { exclude?: string[] } = {}) {
  assertCaller(actor);
  const input = LogCallSchema.parse(raw);

  const lead = await db.lead.findUnique({ where: { id: input.leadId }, select: { id: true, status: true, assignedToId: true } });
  if (!lead) throw new NotFoundError("Lead not found.");
  if (lead.assignedToId !== actor.id) throw new ForbiddenError("This lead is not assigned to you.");

  const now = new Date();
  const followUpDue = input.followUpAt ? parseFollowUpDue(input.followUpAt, now) : null;
  if (followUpDue && input.outcome === "WRONG_NUMBER") {
    throw new AppError("A wrong number closes the lead — remove the follow-up.");
  }

  const path = leadStatusPathForCall(lead.status, {
    outcome: input.outcome,
    disposition: input.disposition,
    hasFollowUp: followUpDue !== null,
  });
  const finalStatus = path.at(-1) ?? lead.status;

  const callId = await db.$transaction(async (tx) => {
    const call = await tx.callLog.create({
      data: {
        leadId: lead.id, userId: actor.id, outcome: input.outcome, remarks: input.remarks,
        durationSec: input.durationSec ?? null, calledAt: now,
      },
      select: { id: true },
    });

    // Optimistic: only succeeds if nobody changed the status / assignee since we read it.
    const res = await tx.lead.updateMany({
      where: { id: lead.id, status: lead.status, assignedToId: actor.id },
      data: { lastCalledAt: now, lastOutcome: input.outcome, callCount: { increment: 1 }, status: finalStatus },
    });
    if (res.count === 0) throw new AppError("This lead changed in the meantime — refresh and try again.", "CONFLICT");

    let from = lead.status;
    if (path.length) {
      await tx.auditLog.createMany({
        data: path.map((to) => {
          const entry = {
            userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: from, toValue: to,
            metadata: { via: "CALL", callLogId: call.id, outcome: input.outcome, ...(to === "CLOSED" ? { reason: "Wrong number" } : {}) },
            createdAt: now,
          } satisfies Prisma.AuditLogCreateManyInput;
          from = to;
          return entry;
        }),
      });
    }

    // This call handles whatever was pending for the lead.
    await tx.followUp.updateMany({ where: { leadId: lead.id, status: "PENDING" }, data: { status: "DONE", completedAt: now } });

    if (followUpDue) {
      await tx.followUp.create({
        data: { leadId: lead.id, userId: actor.id, dueAt: followUpDue, note: input.followUpNote ?? input.remarks?.slice(0, 500) ?? null },
      });
    }
    return call.id;
  });

  const next = await nextLeadToCall(actor, [lead.id, ...(opts.exclude ?? [])]);
  return { callId, status: finalStatus, next };
}

// ───────────────────────── Calling queue ─────────────────────────

export type QueueReason = "OVERDUE" | "DUE_NOW" | "FRESH" | "RETRY" | "LATER_TODAY";
export const QUEUE_REASON_LABEL: Record<QueueReason, string> = {
  OVERDUE: "Overdue follow-up",
  DUE_NOW: "Follow-up due",
  FRESH: "New lead",
  RETRY: "Retry",
  LATER_TODAY: "Follow-up later today",
};

const queueLeadSelect = {
  id: true, name: true, phone: true, city: true, status: true, loanType: true, loanAmount: true,
  lastCalledAt: true, lastOutcome: true, callCount: true, assignedAt: true,
} satisfies Prisma.LeadSelect;

export type QueueItem = {
  reason: QueueReason;
  dueAt: Date | null;
  note: string | null;
  lead: Prisma.LeadGetPayload<{ select: typeof queueLeadSelect }>;
};

/**
 * The staff member's calling queue, in priority order:
 *  (a) overdue / due-now pending follow-ups, (b) fresh ASSIGNED leads never called (oldest assignment first),
 *  (c) CONTACTED leads not called in the last 2 hours, (d) follow-ups due later today.
 */
export async function getCallQueue(actor: Actor, opts: { limit?: number; exclude?: string[] } = {}): Promise<QueueItem[]> {
  assertCaller(actor);
  const limit = Math.min(200, Math.max(1, opts.limit ?? 20));
  const exclude = [...new Set(opts.exclude ?? [])].slice(0, MAX_EXCLUDE);
  const take = limit + exclude.length;
  const now = new Date();
  const { end } = istDayRange(now);
  const leadOpen: Prisma.LeadWhereInput = { assignedToId: actor.id, status: { in: CALLABLE_STATUSES } };
  const notExcluded = exclude.length ? { notIn: exclude } : undefined;

  const [due, fresh, retry, later] = await Promise.all([
    db.followUp.findMany({
      where: { userId: actor.id, status: "PENDING", dueAt: { lte: now }, leadId: notExcluded, lead: leadOpen },
      orderBy: { dueAt: "asc" }, take,
      select: { dueAt: true, note: true, lead: { select: queueLeadSelect } },
    }),
    db.lead.findMany({
      where: { assignedToId: actor.id, status: "ASSIGNED", lastCalledAt: null, id: notExcluded },
      orderBy: [{ assignedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], take,
      select: queueLeadSelect,
    }),
    db.lead.findMany({
      where: {
        assignedToId: actor.id, status: "CONTACTED", id: notExcluded,
        OR: [{ lastCalledAt: null }, { lastCalledAt: { lt: new Date(now.getTime() - RETRY_AFTER_MS) } }],
        // A scheduled follow-up takes over from blind retries.
        followUps: { none: { status: "PENDING", dueAt: { gt: now } } },
      },
      orderBy: { lastCalledAt: { sort: "asc", nulls: "first" } }, take,
      select: queueLeadSelect,
    }),
    db.followUp.findMany({
      where: { userId: actor.id, status: "PENDING", dueAt: { gt: now, lt: end }, leadId: notExcluded, lead: leadOpen },
      orderBy: { dueAt: "asc" }, take,
      select: { dueAt: true, note: true, lead: { select: queueLeadSelect } },
    }),
  ]);

  const seen = new Set<string>();
  const out: QueueItem[] = [];
  const push = (item: QueueItem) => {
    if (out.length >= limit || seen.has(item.lead.id)) return;
    seen.add(item.lead.id);
    out.push(item);
  };
  for (const f of due) push({ reason: now.getTime() - f.dueAt.getTime() > 15 * 60_000 ? "OVERDUE" : "DUE_NOW", dueAt: f.dueAt, note: f.note, lead: f.lead });
  for (const l of fresh) push({ reason: "FRESH", dueAt: null, note: null, lead: l });
  for (const l of retry) push({ reason: "RETRY", dueAt: null, note: null, lead: l });
  for (const f of later) push({ reason: "LATER_TODAY", dueAt: f.dueAt, note: f.note, lead: f.lead });
  return out;
}

/** The single next lead to call, skipping the given lead ids (the one just called / skipped ones). */
export async function nextLeadToCall(actor: Actor, exclude: string[] = []) {
  const [first] = await getCallQueue(actor, { limit: 1, exclude });
  return first ? { id: first.lead.id, name: first.lead.name, reason: first.reason } : null;
}

/** How many leads are waiting in each queue bucket right now. */
export async function queueCounts(actor: Actor) {
  assertCaller(actor);
  const now = new Date();
  const { end } = istDayRange(now);
  const leadOpen: Prisma.LeadWhereInput = { assignedToId: actor.id, status: { in: CALLABLE_STATUSES } };
  const [dueNow, fresh, retry, laterToday] = await Promise.all([
    db.followUp.count({ where: { userId: actor.id, status: "PENDING", dueAt: { lte: now }, lead: leadOpen } }),
    db.lead.count({ where: { assignedToId: actor.id, status: "ASSIGNED", lastCalledAt: null } }),
    db.lead.count({
      where: {
        assignedToId: actor.id, status: "CONTACTED",
        OR: [{ lastCalledAt: null }, { lastCalledAt: { lt: new Date(now.getTime() - RETRY_AFTER_MS) } }],
        followUps: { none: { status: "PENDING", dueAt: { gt: now } } },
      },
    }),
    db.followUp.count({ where: { userId: actor.id, status: "PENDING", dueAt: { gt: now, lt: end }, lead: leadOpen } }),
  ]);
  return { dueNow, fresh, retry, laterToday, total: dueNow + fresh + retry + laterToday };
}

// ───────────────────────── Today's numbers ─────────────────────────

/** Calls made today vs the effective target — used by the header strip on the calling screen. */
export async function todayProgress(actor: Actor) {
  const { start, end } = istDayRange();
  const [calls, target] = await Promise.all([
    db.callLog.count({ where: { userId: actor.id, calledAt: { gte: start, lt: end } } }),
    effectiveTarget(actor.id),
  ]);
  return { calls, target };
}

/** Everything the staff "Today" page needs, scoped to the actor. */
export async function staffToday(actor: Actor) {
  assertCaller(actor);
  const now = new Date();
  const { start, end } = istDayRange(now);
  const [progress, outcomes, interested, followDueToday, followOverdue, assignedToday, assignedTodayCount] = await Promise.all([
    todayProgress(actor),
    db.callLog.groupBy({ by: ["outcome"], where: { userId: actor.id, calledAt: { gte: start, lt: end } }, _count: { _all: true } }),
    db.auditLog.findMany({
      where: { userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", toValue: "INTERESTED", createdAt: { gte: start, lt: end } },
      distinct: ["entityId"], select: { entityId: true },
    }),
    db.followUp.count({ where: { userId: actor.id, status: "PENDING", dueAt: { gte: now, lt: end }, lead: { assignedToId: actor.id } } }),
    db.followUp.count({ where: { userId: actor.id, status: "PENDING", dueAt: { lt: now }, lead: { assignedToId: actor.id } } }),
    db.lead.findMany({
      where: { assignedToId: actor.id, assignedAt: { gte: start, lt: end } },
      orderBy: { assignedAt: "asc" }, take: 50,
      select: queueLeadSelect,
    }),
    db.lead.count({ where: { assignedToId: actor.id, assignedAt: { gte: start, lt: end } } }),
  ]);
  const byOutcome = Object.fromEntries(CALL_OUTCOMES.map((o) => [o, 0])) as Record<(typeof CALL_OUTCOMES)[number], number>;
  for (const r of outcomes) byOutcome[r.outcome] = r._count._all;
  return {
    ...progress,
    connected: byOutcome.CONNECTED,
    byOutcome,
    interested: interested.length,
    followDueToday,
    followOverdue,
    assignedToday,
    assignedTodayCount,
  };
}

// ───────────────────────── Staff "My leads" list ─────────────────────────

export const MY_LEAD_TABS = ["open", "interested", "not_interested", "follow_up", "contacted", "new_today", "converted"] as const;
export type MyLeadTab = (typeof MY_LEAD_TABS)[number];

function myLeadTabWhere(tab: MyLeadTab): Prisma.LeadWhereInput {
  switch (tab) {
    case "open": return { status: { in: [...CALLABLE_STATUSES, "NOT_INTERESTED"] } };
    case "interested": return { status: "INTERESTED" };
    case "not_interested": return { status: "NOT_INTERESTED" };
    case "follow_up": return { status: "FOLLOW_UP" };
    case "contacted": return { status: "CONTACTED" };
    case "converted": return { status: "CONVERTED" };
    case "new_today": {
      const { start, end } = istDayRange();
      return { assignedAt: { gte: start, lt: end } };
    }
  }
}

/** The staff member's own leads by tab — scoped through buildLeadWhere (same rules as listLeads). */
export async function listMyLeads(actor: Actor, f: { tab?: MyLeadTab; q?: string; page?: number; pageSize?: number }) {
  assertCaller(actor);
  const tab = f.tab ?? "open";
  const pageSize = Math.min(100, Math.max(10, f.pageSize ?? 25));
  const page = Math.max(1, f.page ?? 1);
  const base = buildLeadWhere(actor, { q: f.q });
  const where: Prisma.LeadWhereInput = { AND: [base, myLeadTabWhere(tab)] };
  const [total, rows, counts] = await Promise.all([
    db.lead.count({ where }),
    db.lead.findMany({
      where,
      orderBy: tab === "follow_up" ? [{ lastCalledAt: { sort: "asc", nulls: "first" } }] : [{ assignedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize, take: pageSize,
      select: {
        ...queueLeadSelect,
        followUps: { where: { status: "PENDING" }, orderBy: { dueAt: "asc" }, take: 1, select: { dueAt: true } },
      },
    }),
    Promise.all(MY_LEAD_TABS.map((t) => db.lead.count({ where: { AND: [base, myLeadTabWhere(t)] } }))),
  ]);
  return {
    rows: rows.map(({ followUps, ...r }) => ({ ...r, nextFollowUp: followUps[0]?.dueAt ?? null })),
    total, page, pageSize, tab,
    counts: Object.fromEntries(MY_LEAD_TABS.map((t, i) => [t, counts[i] ?? 0])) as Record<MyLeadTab, number>,
  };
}
