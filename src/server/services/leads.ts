import "server-only";
import type { LeadStatus, LoanType, Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertAdmin, assertLeadAccess, isAdmin, leadScope, type Actor } from "@/server/policies";
import { assertLeadTransition } from "@/server/workflow/lead";
import { istRangeFromKeys } from "@/server/time";
import {
  LeadCreateSchema, LeadInputSchema, LeadUpdateSchema, MAX_IMPORT_ROWS,
  type LeadInput, type LeadParsed,
} from "@/features/leads/schemas";

export type LeadFilters = {
  q?: string;
  status?: string;
  assignee?: string; // user id | "unassigned"
  loanType?: string;
  source?: string;
  from?: string; // IST yyyy-mm-dd (created)
  to?: string;
  page?: number;
  pageSize?: number;
  sort?: "recent" | "oldest" | "name" | "lastCalled";
};

const LEAD_STATUS_SET = new Set(["NEW", "ASSIGNED", "CONTACTED", "INTERESTED", "NOT_INTERESTED", "FOLLOW_UP", "CONVERTED", "CLOSED"]);
const LOAN_TYPE_SET = new Set(["PERSONAL", "HOME", "BUSINESS", "VEHICLE", "LAP", "GOLD", "EDUCATION"]);

export function buildLeadWhere(actor: Actor, f: LeadFilters): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = { ...leadScope(actor) };
  if (f.q) {
    const digits = f.q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: f.q, mode: "insensitive" } },
      { email: { contains: f.q, mode: "insensitive" } },
      { city: { contains: f.q, mode: "insensitive" } },
      ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
    ];
  }
  if (f.status && LEAD_STATUS_SET.has(f.status)) where.status = f.status as LeadStatus;
  if (f.loanType && LOAN_TYPE_SET.has(f.loanType)) where.loanType = f.loanType as LoanType;
  if (f.source) where.source = f.source;
  if (isAdmin(actor) && f.assignee) where.assignedToId = f.assignee === "unassigned" ? null : f.assignee;
  if (f.from || f.to) {
    const { start, end } = istRangeFromKeys(f.from ?? "2000-01-01", f.to ?? "2100-01-01");
    where.createdAt = { gte: start, lt: end };
  }
  return where;
}

export async function listLeads(actor: Actor, f: LeadFilters) {
  const pageSize = Math.min(100, Math.max(10, f.pageSize ?? 25));
  const page = Math.max(1, f.page ?? 1);
  const where = buildLeadWhere(actor, f);
  const orderBy: Prisma.LeadOrderByWithRelationInput[] =
    f.sort === "oldest" ? [{ createdAt: "asc" }] : f.sort === "name" ? [{ name: "asc" }] : f.sort === "lastCalled" ? [{ lastCalledAt: { sort: "desc", nulls: "last" } }] : [{ createdAt: "desc" }];
  const [total, rows] = await Promise.all([
    db.lead.count({ where }),
    db.lead.findMany({
      where, orderBy, skip: (page - 1) * pageSize, take: pageSize,
      select: {
        id: true, name: true, phone: true, city: true, loanType: true, loanAmount: true, status: true, source: true,
        createdAt: true, lastCalledAt: true, lastOutcome: true, callCount: true,
        assignedTo: { select: { id: true, name: true, isActive: true } },
      },
    }),
  ]);
  return { rows, total, page, pageSize };
}

export async function leadSources() {
  const rows = await db.lead.groupBy({ by: ["source"], _count: { _all: true }, orderBy: { source: "asc" } });
  return rows.map((r) => r.source);
}

export async function getLead(actor: Actor, id: string) {
  const lead = await db.lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true, isActive: true } },
      createdBy: { select: { name: true } },
      callLogs: { orderBy: { calledAt: "desc" }, take: 50, include: { user: { select: { name: true } } } },
      followUps: { orderBy: { dueAt: "desc" }, take: 30, include: { user: { select: { name: true } } } },
      documents: { orderBy: { type: "asc" }, include: { uploadedBy: { select: { name: true } }, verifiedBy: { select: { name: true } } } },
      applications: {
        orderBy: { createdAt: "desc" },
        include: { scheme: { select: { name: true } }, bank: { select: { name: true } }, owner: { select: { name: true } } },
      },
      assignments: { orderBy: { createdAt: "desc" }, take: 10, include: { assignedTo: { select: { name: true } }, assignedBy: { select: { name: true } } } },
    },
  });
  if (!lead) throw new NotFoundError("Lead not found.");
  assertLeadAccess(actor, lead);
  const history = await db.auditLog.findMany({
    where: { entityType: "LEAD", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: { user: { select: { name: true } } },
  });
  return { ...lead, history };
}

function toLeadData(input: LeadParsed) {
  return {
    name: input.name, phone: input.phone, altPhone: input.altPhone ?? null, email: input.email ?? null, city: input.city ?? null,
    monthlyIncome: input.monthlyIncome ?? null, employmentType: input.employmentType ?? null, loanType: input.loanType ?? null,
    loanAmount: input.loanAmount ?? null, notes: input.notes ?? null,
  };
}

export async function createLead(actor: Actor, raw: LeadInput & { assignedToId?: string | null }) {
  assertAdmin(actor);
  const input = LeadCreateSchema.parse(raw);
  const dup = await db.lead.findUnique({ where: { phone: input.phone }, select: { id: true, name: true } });
  if (dup) throw new AppError(`A lead with this phone already exists (${dup.name}).`);
  if (input.assignedToId) {
    const staff = await db.user.findFirst({ where: { id: input.assignedToId, role: "STAFF", isActive: true } });
    if (!staff) throw new AppError("Choose an active staff member to assign to.");
  }
  return db.$transaction(async (tx) => {
    const now = new Date();
    const lead = await tx.lead.create({
      data: {
        ...toLeadData(input), source: input.source ?? "MANUAL", createdById: actor.id,
        ...(input.assignedToId ? { status: "ASSIGNED", assignedToId: input.assignedToId, assignedAt: now } : {}),
      },
    });
    await audit(tx, { userId: actor.id, action: "LEAD_CREATED", entityType: "LEAD", entityId: lead.id, toValue: "NEW" });
    if (input.assignedToId) {
      await tx.leadAssignment.create({ data: { leadId: lead.id, assignedToId: input.assignedToId, assignedById: actor.id, method: "MANUAL" } });
      await audit(tx, { userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: "NEW", toValue: "ASSIGNED" });
    }
    return { id: lead.id };
  });
}

export async function updateLead(actor: Actor, raw: LeadInput & { id: string }) {
  const input = LeadUpdateSchema.parse(raw);
  const lead = await db.lead.findUnique({ where: { id: input.id }, select: { id: true, assignedToId: true, phone: true } });
  if (!lead) throw new NotFoundError("Lead not found.");
  assertLeadAccess(actor, lead);
  if (input.phone !== lead.phone) {
    const dup = await db.lead.findUnique({ where: { phone: input.phone }, select: { id: true } });
    if (dup) throw new AppError("Another lead already uses this phone number.");
  }
  await db.$transaction(async (tx) => {
    await tx.lead.update({ where: { id: input.id }, data: { ...toLeadData(input), ...(isAdmin(actor) && input.source ? { source: input.source } : {}) } });
    await audit(tx, { userId: actor.id, action: "LEAD_UPDATED", entityType: "LEAD", entityId: input.id });
  });
}

export async function closeLead(actor: Actor, id: string, reason: string) {
  if (!reason?.trim()) throw new AppError("Give a reason for closing the lead.");
  const lead = await db.lead.findUnique({ where: { id }, select: { id: true, assignedToId: true, status: true } });
  if (!lead) throw new NotFoundError("Lead not found.");
  assertLeadAccess(actor, lead);
  assertLeadTransition(lead.status, "CLOSED");
  await db.$transaction(async (tx) => {
    const res = await tx.lead.updateMany({ where: { id, status: lead.status }, data: { status: "CLOSED", notes: undefined } });
    if (res.count === 0) throw new AppError("The lead changed in the meantime — refresh and try again.");
    await tx.followUp.updateMany({ where: { leadId: id, status: "PENDING" }, data: { status: "CANCELLED" } });
    await audit(tx, { userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: id, fromValue: lead.status, toValue: "CLOSED", metadata: { reason } });
  });
}

export async function deleteLead(actor: Actor, id: string) {
  assertAdmin(actor);
  const lead = await db.lead.findUnique({ where: { id }, select: { id: true, status: true, _count: { select: { applications: true, callLogs: true } } } });
  if (!lead) throw new NotFoundError("Lead not found.");
  if (lead._count.applications > 0 || lead._count.callLogs > 0) {
    throw new AppError("This lead has call or application history — close it instead of deleting.");
  }
  await db.$transaction(async (tx) => {
    await tx.lead.delete({ where: { id } });
    await audit(tx, { userId: actor.id, action: "LEAD_DELETED", entityType: "LEAD", entityId: id, fromValue: lead.status });
  });
}

/** Returns which of the given phone numbers already exist as leads. */
export async function findExistingPhones(actor: Actor, phones: string[]) {
  assertAdmin(actor);
  const unique = [...new Set(phones.filter(Boolean))].slice(0, MAX_IMPORT_ROWS);
  const found = await db.lead.findMany({ where: { phone: { in: unique } }, select: { phone: true, name: true } });
  return found;
}

export type ImportRowResult = { row: number; status: "imported" | "invalid" | "duplicate_file" | "duplicate_db"; errors: string[]; input: LeadInput };

/**
 * Validates and inserts leads. Rows are numbered as in the spreadsheet (header = row 1).
 * Invalid and duplicate rows are skipped and reported; valid rows are inserted in one transaction.
 */
export async function importLeads(actor: Actor, rows: LeadInput[], opts: { autoAssign?: boolean; source?: string }) {
  assertAdmin(actor);
  if (rows.length === 0) throw new AppError("The file has no data rows.");
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(`At most ${MAX_IMPORT_ROWS} rows per upload.`);

  const results: ImportRowResult[] = [];
  const valid: Array<{ row: number; data: LeadParsed }> = [];
  const seen = new Map<string, number>();
  rows.forEach((input, i) => {
    const rowNo = i + 2;
    const parsed = LeadInputSchema.safeParse(input);
    if (!parsed.success) {
      results.push({ row: rowNo, status: "invalid", errors: parsed.error.issues.map((e) => `${String(e.path[0] ?? "row")}: ${e.message}`), input });
      return;
    }
    const prev = seen.get(parsed.data.phone);
    if (prev) {
      results.push({ row: rowNo, status: "duplicate_file", errors: [`Same phone as row ${prev}`], input });
      return;
    }
    seen.set(parsed.data.phone, rowNo);
    valid.push({ row: rowNo, data: parsed.data });
  });

  const existing = new Map(
    (await db.lead.findMany({ where: { phone: { in: valid.map((v) => v.data.phone) } }, select: { phone: true, name: true } })).map((l) => [l.phone, l.name]),
  );
  const toInsert = valid.filter((v) => {
    const name = existing.get(v.data.phone);
    if (name) results.push({ row: v.row, status: "duplicate_db", errors: [`Phone already exists (lead: ${name})`], input: rows[v.row - 2]! });
    return !name;
  });

  const source = opts.source?.trim() || "IMPORT";
  const insertedIds: string[] = [];
  if (toInsert.length) {
    await db.$transaction(async (tx) => {
      const created = await tx.lead.createManyAndReturn({
        data: toInsert.map((v) => ({ ...toLeadData(v.data), source: v.data.source ?? source, createdById: actor.id })),
        select: { id: true, phone: true },
        skipDuplicates: true,
      });
      insertedIds.push(...created.map((c) => c.id));
      await tx.auditLog.createMany({
        data: created.map((c) => ({ userId: actor.id, action: "LEAD_IMPORTED", entityType: "LEAD", entityId: c.id, toValue: "NEW" })),
      });
      const createdPhones = new Set(created.map((c) => c.phone));
      for (const v of toInsert) {
        results.push(createdPhones.has(v.data.phone)
          ? { row: v.row, status: "imported", errors: [], input: rows[v.row - 2]! }
          : { row: v.row, status: "duplicate_db", errors: ["Phone was added by someone else during the import"], input: rows[v.row - 2]! });
      }
    }, { timeout: 60_000 });
  }
  results.sort((a, b) => a.row - b.row);
  return {
    imported: insertedIds.length,
    invalid: results.filter((r) => r.status === "invalid").length,
    duplicates: results.filter((r) => r.status.startsWith("duplicate")).length,
    insertedIds,
    problems: results.filter((r) => r.status !== "imported"),
  };
}
