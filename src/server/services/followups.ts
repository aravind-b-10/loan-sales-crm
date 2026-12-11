import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertFollowUpAccess, isAdmin, leadScope, ownedScope, type Actor } from "@/server/policies";
import { istDayRange, parseIstDateTimeLocal } from "@/server/time";

export const FOLLOW_UP_BUCKETS = ["today", "overdue", "upcoming", "done"] as const;
export type FollowUpBucket = (typeof FOLLOW_UP_BUCKETS)[number];

export const MAX_FOLLOW_UP_DAYS = 60;

/**
 * Parses an IST datetime-local value for a follow-up and checks it is in the future
 * (1 minute grace for slow submits) and at most MAX_FOLLOW_UP_DAYS ahead.
 */
export function parseFollowUpDue(value: string, now = new Date()): Date {
  const due = parseIstDateTimeLocal(value);
  if (!due) throw new AppError("Enter a valid follow-up date and time.");
  if (due.getTime() < now.getTime() - 60_000) throw new AppError("The follow-up time must be in the future.");
  if (due.getTime() > now.getTime() + MAX_FOLLOW_UP_DAYS * 86_400_000) {
    throw new AppError(`Follow-ups can be scheduled at most ${MAX_FOLLOW_UP_DAYS} days ahead.`);
  }
  return due;
}

export type FollowUpFilters = { bucket?: FollowUpBucket; staffId?: string; q?: string; page?: number; pageSize?: number };

function bucketWhere(bucket: FollowUpBucket, now: Date): Prisma.FollowUpWhereInput {
  const { end } = istDayRange(now);
  switch (bucket) {
    case "overdue":
      return { status: "PENDING", dueAt: { lt: now } };
    case "today":
      return { status: "PENDING", dueAt: { gte: now, lt: end } };
    case "upcoming":
      return { status: "PENDING", dueAt: { gte: end } };
    case "done":
      return { status: { in: ["DONE", "CANCELLED"] } };
  }
}

function baseWhere(actor: Actor, f: Pick<FollowUpFilters, "staffId" | "q">): Prisma.FollowUpWhereInput {
  const where: Prisma.FollowUpWhereInput = { ...ownedScope(actor) };
  // Staff only ever see follow-ups on leads that are still theirs.
  if (!isAdmin(actor)) where.lead = { assignedToId: actor.id };
  if (isAdmin(actor) && f.staffId) where.userId = f.staffId;
  const q = f.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const leadQ: Prisma.LeadWhereInput = {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
      ],
    };
    where.AND = [{ lead: leadQ }];
  }
  return where;
}

export async function listFollowUps(actor: Actor, f: FollowUpFilters) {
  const bucket = f.bucket ?? "today";
  const pageSize = Math.min(100, Math.max(10, f.pageSize ?? 25));
  const page = Math.max(1, f.page ?? 1);
  const now = new Date();
  const where: Prisma.FollowUpWhereInput = { ...baseWhere(actor, f), ...bucketWhere(bucket, now) };
  const orderBy: Prisma.FollowUpOrderByWithRelationInput[] =
    bucket === "done" ? [{ completedAt: { sort: "desc", nulls: "last" } }, { dueAt: "desc" }] : [{ dueAt: "asc" }];
  const [total, rows] = await Promise.all([
    db.followUp.count({ where }),
    db.followUp.findMany({
      where, orderBy, skip: (page - 1) * pageSize, take: pageSize,
      select: {
        id: true, dueAt: true, note: true, status: true, completedAt: true, createdAt: true,
        user: { select: { id: true, name: true } },
        lead: { select: { id: true, name: true, phone: true, city: true, status: true, loanType: true, loanAmount: true, lastOutcome: true } },
      },
    }),
  ]);
  return { rows, total, page, pageSize, bucket };
}

export type FollowUpRow = Awaited<ReturnType<typeof listFollowUps>>["rows"][number];

export async function followUpCounts(actor: Actor, f: Pick<FollowUpFilters, "staffId" | "q"> = {}) {
  const now = new Date();
  const base = baseWhere(actor, f);
  const [today, overdue, upcoming, done] = await Promise.all(
    FOLLOW_UP_BUCKETS.map((b) => db.followUp.count({ where: { ...base, ...bucketWhere(b, now) } })),
  );
  return { today: today!, overdue: overdue!, upcoming: upcoming!, done: done! };
}

async function loadPending(actor: Actor, id: string) {
  const f = await db.followUp.findUnique({
    where: { id },
    select: { id: true, userId: true, status: true, dueAt: true, leadId: true, lead: { select: { assignedToId: true, status: true } } },
  });
  if (!f) throw new NotFoundError("Follow-up not found.");
  assertFollowUpAccess(actor, f);
  if (!isAdmin(actor) && f.lead.assignedToId !== actor.id) throw new AppError("This lead is no longer assigned to you.", "FORBIDDEN");
  if (f.status !== "PENDING") throw new AppError("This follow-up is already completed or cancelled.");
  return f;
}

const IdSchema = z.string().min(1).max(64);
const RescheduleSchema = z.object({ id: IdSchema, dueAt: z.string().min(1, "Pick a date and time."), note: z.string().trim().max(500).optional() });

export async function rescheduleFollowUp(actor: Actor, raw: { id: string; dueAt: string; note?: string }) {
  const input = RescheduleSchema.parse(raw);
  const f = await loadPending(actor, input.id);
  if (f.lead.status === "CLOSED") throw new AppError("This lead is closed.");
  const due = parseFollowUpDue(input.dueAt);
  await db.$transaction(async (tx) => {
    const res = await tx.followUp.updateMany({
      where: { id: f.id, status: "PENDING" },
      data: { dueAt: due, ...(input.note !== undefined ? { note: input.note || null } : {}) },
    });
    if (res.count === 0) throw new AppError("The follow-up changed in the meantime — refresh and try again.", "CONFLICT");
    await audit(tx, {
      userId: actor.id, action: "FOLLOW_UP_RESCHEDULED", entityType: "FOLLOW_UP", entityId: f.id,
      fromValue: f.dueAt.toISOString(), toValue: due.toISOString(), metadata: { leadId: f.leadId },
    });
  });
}

async function finish(actor: Actor, id: string, status: "DONE" | "CANCELLED") {
  const f = await loadPending(actor, IdSchema.parse(id));
  await db.$transaction(async (tx) => {
    const res = await tx.followUp.updateMany({
      where: { id: f.id, status: "PENDING" },
      data: { status, completedAt: new Date() },
    });
    if (res.count === 0) throw new AppError("The follow-up changed in the meantime — refresh and try again.", "CONFLICT");
    await audit(tx, {
      userId: actor.id, action: status === "DONE" ? "FOLLOW_UP_DONE" : "FOLLOW_UP_CANCELLED", entityType: "FOLLOW_UP",
      entityId: f.id, fromValue: "PENDING", toValue: status, metadata: { leadId: f.leadId },
    });
  });
}

export const completeFollowUp = (actor: Actor, id: string) => finish(actor, id, "DONE");
export const cancelFollowUp = (actor: Actor, id: string) => finish(actor, id, "CANCELLED");

/** Interested / converted customer counts across the actor's scope (admin: everyone). */
export async function customerCounts(actor: Actor, f: { staffId?: string } = {}) {
  const scope: Prisma.LeadWhereInput = { ...leadScope(actor), ...(isAdmin(actor) && f.staffId ? { assignedToId: f.staffId } : {}) };
  const [interested, converted] = await Promise.all([
    db.lead.count({ where: { ...scope, status: "INTERESTED" } }),
    db.lead.count({ where: { ...scope, status: "CONVERTED" } }),
  ]);
  return { interested, converted };
}
