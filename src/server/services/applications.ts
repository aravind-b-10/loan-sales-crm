import "server-only";
import { randomInt } from "node:crypto";
import { Prisma, type ApplicationStatus } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { applicationScope, assertApplicationAccess, assertLeadAccess, isAdmin, type Actor } from "@/server/policies";
import { allowedApplicationTransitions, APPLICATION_STATUSES, assertApplicationTransition } from "@/server/workflow/application";
import { assertLeadTransition } from "@/server/workflow/lead";
import { istDateKey, istRangeFromKeys } from "@/server/time";
import { CreateApplicationSchema, TransitionSchema, type CreateApplicationInput, type TransitionInput } from "@/features/applications/schemas";

const APP_STATUS_SET = new Set<string>(APPLICATION_STATUSES);
/** Lead statuses from which an application may be opened. */
const LEAD_STATUSES_FOR_APPLICATION = new Set(["INTERESTED", "FOLLOW_UP", "CONVERTED"]);

export type ApplicationFilters = {
  q?: string;
  status?: string;
  bank?: string;
  scheme?: string;
  staff?: string;
  from?: string; // IST yyyy-mm-dd (created)
  to?: string;
  page?: number;
  pageSize?: number;
};

/** `LD-YYMM-XXXXX` (IST month). */
function newApplicationNo(now = new Date()) {
  const key = istDateKey(now); // YYYY-MM-DD
  return `LD-${key.slice(2, 4)}${key.slice(5, 7)}-${String(randomInt(0, 100_000)).padStart(5, "0")}`;
}

function isUniqueViolation(err: unknown, field: string) {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false;
  const target = (err.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(target) ? target.includes(field) : typeof target === "string" ? target.includes(field) : false;
}

export async function createApplication(actor: Actor, raw: CreateApplicationInput) {
  const input = CreateApplicationSchema.parse(raw);
  const lead = await db.lead.findUnique({
    where: { id: input.leadId },
    select: { id: true, name: true, status: true, assignedToId: true, assignedTo: { select: { isActive: true } } },
  });
  if (!lead) throw new NotFoundError("Lead not found.");
  assertLeadAccess(actor, lead);
  if (!lead.assignedToId) throw new AppError("Assign this lead to a staff member before creating an application.");
  if (!lead.assignedTo?.isActive) throw new AppError("The lead's assigned staff member is inactive — reassign the lead first.");
  if (!LEAD_STATUSES_FOR_APPLICATION.has(lead.status)) {
    throw new AppError("Applications can only be created for interested or follow-up leads.");
  }
  const scheme = await db.loanScheme.findUnique({
    where: { id: input.schemeId },
    include: { bank: { select: { id: true, name: true, isActive: true } } },
  });
  if (!scheme || !scheme.isActive || !scheme.bank.isActive) throw new AppError("This scheme is not available any more — pick another one.");
  if (input.requestedAmount < scheme.minAmount || input.requestedAmount > scheme.maxAmount) {
    throw new AppError(`Amount must be between ₹${scheme.minAmount.toLocaleString("en-IN")} and ₹${scheme.maxAmount.toLocaleString("en-IN")} for this scheme.`);
  }
  if (input.tenureMonths < scheme.minTenureMonths || input.tenureMonths > scheme.maxTenureMonths) {
    throw new AppError(`Tenure must be between ${scheme.minTenureMonths} and ${scheme.maxTenureMonths} months for this scheme.`);
  }
  const ownerId = lead.assignedToId;
  const convert = lead.status !== "CONVERTED";
  if (convert) assertLeadTransition(lead.status, "CONVERTED");

  for (let attempt = 0; attempt < 6; attempt++) {
    const applicationNo = newApplicationNo();
    try {
      return await db.$transaction(async (tx) => {
        const app = await tx.loanApplication.create({
          data: {
            applicationNo, leadId: lead.id, schemeId: scheme.id, bankId: scheme.bankId, ownerId,
            requestedAmount: input.requestedAmount, tenureMonths: input.tenureMonths, status: "DOCUMENTS_PENDING",
          },
        });
        await tx.applicationStatusHistory.create({
          data: { applicationId: app.id, fromStatus: null, toStatus: "DOCUMENTS_PENDING", note: `Application created for ${scheme.bank.name} · ${scheme.name}`, changedById: actor.id },
        });
        await audit(tx, { userId: actor.id, action: "APPLICATION_CREATED", entityType: "APPLICATION", entityId: app.id, toValue: "DOCUMENTS_PENDING", metadata: { applicationNo, leadId: lead.id } });
        if (convert) {
          const res = await tx.lead.updateMany({ where: { id: lead.id, status: lead.status }, data: { status: "CONVERTED" } });
          if (res.count === 0) throw new AppError("The lead changed in the meantime — refresh and try again.", "CONFLICT");
          await audit(tx, {
            userId: actor.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: lead.status, toValue: "CONVERTED",
            metadata: { reason: `Application ${applicationNo} created`, applicationId: app.id },
          });
        }
        // One document row per required type; existing rows (incl. already VERIFIED ones) are reused.
        for (const type of scheme.requiredDocuments) {
          await tx.document.upsert({
            where: { leadId_type: { leadId: lead.id, type } },
            create: { leadId: lead.id, type },
            update: {},
          });
        }
        return { id: app.id, applicationNo };
      });
    } catch (err) {
      if (isUniqueViolation(err, "applicationNo")) continue;
      throw err;
    }
  }
  throw new AppError("Could not allocate an application number — please try again.");
}

function buildWhere(actor: Actor, f: ApplicationFilters, opts: { ignoreStatus?: boolean } = {}): Prisma.LoanApplicationWhereInput {
  const where: Prisma.LoanApplicationWhereInput = { ...applicationScope(actor) };
  if (!opts.ignoreStatus && f.status && APP_STATUS_SET.has(f.status)) where.status = f.status as ApplicationStatus;
  if (f.bank) where.bankId = f.bank;
  if (f.scheme) where.schemeId = f.scheme;
  if (isAdmin(actor) && f.staff) where.ownerId = f.staff;
  if (f.q) {
    const digits = f.q.replace(/\D/g, "");
    where.OR = [
      { applicationNo: { contains: f.q.trim(), mode: "insensitive" } },
      { lead: { name: { contains: f.q.trim(), mode: "insensitive" } } },
      ...(digits.length >= 3 ? [{ lead: { phone: { contains: digits } } }] : []),
      { bankReference: { contains: f.q.trim(), mode: "insensitive" } },
    ];
  }
  if (f.from || f.to) {
    const { start, end } = istRangeFromKeys(f.from ?? "2000-01-01", f.to ?? "2100-01-01");
    where.createdAt = { gte: start, lt: end };
  }
  return where;
}

export async function listApplications(actor: Actor, f: ApplicationFilters) {
  const pageSize = Math.min(100, Math.max(10, f.pageSize ?? 25));
  const page = Math.max(1, f.page ?? 1);
  const where = buildWhere(actor, f);
  const [total, rows] = await Promise.all([
    db.loanApplication.count({ where }),
    db.loanApplication.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true, applicationNo: true, status: true, requestedAmount: true, approvedAmount: true, disbursedAmount: true,
        tenureMonths: true, createdAt: true, updatedAt: true,
        lead: { select: { id: true, name: true, phone: true, city: true } },
        scheme: { select: { name: true, loanType: true } },
        bank: { select: { name: true, code: true } },
        owner: { select: { id: true, name: true } },
      },
    }),
  ]);
  return { rows, total, page, pageSize };
}
export type ApplicationListRow = Awaited<ReturnType<typeof listApplications>>["rows"][number];

/** Count and money per stage for the current filters (status filter ignored so every stage shows). */
export async function applicationPipeline(actor: Actor, f: ApplicationFilters) {
  const where = buildWhere(actor, f, { ignoreStatus: true });
  const groups = await db.loanApplication.groupBy({
    by: ["status"],
    where,
    _count: { _all: true },
    _sum: { requestedAmount: true, approvedAmount: true, disbursedAmount: true },
  });
  const byStatus = new Map(groups.map((g) => [g.status, g]));
  return APPLICATION_STATUSES.map((status) => {
    const g = byStatus.get(status);
    const amount =
      status === "DISBURSED" ? g?._sum.disbursedAmount ?? 0
      : status === "APPROVED" ? g?._sum.approvedAmount ?? 0
      : g?._sum.requestedAmount ?? 0;
    return { status, count: g?._count._all ?? 0, amount };
  });
}

export async function getApplication(actor: Actor, id: string) {
  const app = await db.loanApplication.findUnique({
    where: { id },
    include: {
      lead: {
        select: {
          id: true, name: true, phone: true, email: true, city: true, status: true, loanType: true, monthlyIncome: true, employmentType: true, assignedToId: true,
          documents: {
            orderBy: { type: "asc" },
            include: { uploadedBy: { select: { name: true } }, verifiedBy: { select: { name: true } } },
          },
        },
      },
      scheme: true,
      bank: { select: { id: true, name: true, code: true, contactName: true, contactPhone: true, contactEmail: true } },
      owner: { select: { id: true, name: true, isActive: true } },
      history: { orderBy: { createdAt: "asc" }, include: { changedBy: { select: { name: true, role: true } } } },
    },
  });
  if (!app) throw new NotFoundError("Application not found.");
  assertApplicationAccess(actor, app);
  const docsByType = new Map(app.lead.documents.map((d) => [d.type, d]));
  const requiredDocs = app.scheme.requiredDocuments.map((type) => ({ type, doc: docsByType.get(type) ?? null }));
  const missingVerified = requiredDocs.filter((r) => r.doc?.status !== "VERIFIED").map((r) => r.type);
  const canManageDocs = isAdmin(actor) || app.lead.assignedToId === actor.id;
  return {
    ...app,
    requiredDocs,
    missingVerified,
    canManageDocs,
    allowedTransitions: allowedApplicationTransitions(actor.role, app.status),
  };
}
export type ApplicationDetail = Awaited<ReturnType<typeof getApplication>>;

const TIMESTAMP_FIELD: Partial<Record<ApplicationStatus, "submittedAt" | "approvedAt" | "rejectedAt" | "disbursedAt" | "closedAt">> = {
  SUBMITTED_TO_BANK: "submittedAt",
  APPROVED: "approvedAt",
  REJECTED: "rejectedAt",
  DISBURSED: "disbursedAt",
  CLOSED: "closedAt",
};

export async function transitionApplication(actor: Actor, raw: TransitionInput) {
  const input = TransitionSchema.parse(raw);
  const app = await db.loanApplication.findUnique({
    where: { id: input.id },
    include: {
      scheme: { select: { requiredDocuments: true, maxAmount: true, interestRateMin: true, interestRateMax: true } },
      lead: { select: { documents: { where: { status: "VERIFIED" }, select: { type: true } } } },
    },
  });
  if (!app) throw new NotFoundError("Application not found.");
  assertApplicationAccess(actor, app);
  const verified = new Set(app.lead.documents.map((d) => d.type));
  const missingDocuments = app.scheme.requiredDocuments.filter((t) => !verified.has(t));
  const from = app.status;
  const to = input.to;

  assertApplicationTransition({
    role: actor.role, from, to, missingDocuments,
    approvedAmount: input.approvedAmount ?? null,
    interestRate: input.interestRate ?? null,
    disbursedAmount: input.disbursedAmount ?? null,
    currentApprovedAmount: app.approvedAmount,
    schemeMaxAmount: app.scheme.maxAmount,
    reason: input.reason ?? null,
  });
  if (to === "APPROVED" && input.interestRate !== undefined) {
    const { interestRateMin: min, interestRateMax: max } = app.scheme;
    if (input.interestRate < min || input.interestRate > max) {
      throw new AppError(`Interest rate must be within the scheme range (${min}% – ${max}%).`);
    }
  }

  const now = new Date();
  const data: Prisma.LoanApplicationUpdateManyMutationInput = { status: to };
  const ts = TIMESTAMP_FIELD[to];
  if (ts) data[ts] = now;
  if (to === "SUBMITTED_TO_BANK" && input.bankReference) data.bankReference = input.bankReference;
  if (to === "APPROVED") {
    data.approvedAmount = input.approvedAmount;
    data.interestRate = input.interestRate;
    if (input.bankReference) data.bankReference = input.bankReference;
  }
  if (to === "REJECTED") data.rejectionReason = input.reason;
  if (to === "DISBURSED") data.disbursedAmount = input.disbursedAmount;

  const note = [input.reason, input.note].filter(Boolean).join(" — ") || null;
  await db.$transaction(async (tx) => {
    const res = await tx.loanApplication.updateMany({ where: { id: app.id, status: from }, data });
    if (res.count === 0) throw new AppError("The application changed in the meantime — refresh and try again.", "CONFLICT");
    await tx.applicationStatusHistory.create({
      data: { applicationId: app.id, fromStatus: from, toStatus: to, note, changedById: actor.id },
    });
    await audit(tx, {
      userId: actor.id, action: "APPLICATION_STATUS", entityType: "APPLICATION", entityId: app.id, fromValue: from, toValue: to,
      metadata: {
        reason: input.reason ?? null,
        ...(input.bankReference ? { bankReference: input.bankReference } : {}),
        ...(input.approvedAmount !== undefined && to === "APPROVED" ? { approvedAmount: input.approvedAmount, interestRate: input.interestRate ?? null } : {}),
        ...(input.disbursedAmount !== undefined && to === "DISBURSED" ? { disbursedAmount: input.disbursedAmount } : {}),
      },
    });
  });
  return { status: to };
}

/** Creates any missing document rows for an application's scheme (e.g. after the scheme's checklist changed). */
export async function requestApplicationDocuments(actor: Actor, id: string) {
  const app = await db.loanApplication.findUnique({
    where: { id },
    select: { id: true, ownerId: true, leadId: true, status: true, scheme: { select: { requiredDocuments: true } }, lead: { select: { assignedToId: true } } },
  });
  if (!app) throw new NotFoundError("Application not found.");
  assertApplicationAccess(actor, app);
  assertLeadAccess(actor, app.lead);
  if (app.status === "CLOSED") throw new AppError("This application is closed.");
  const existing = await db.document.findMany({ where: { leadId: app.leadId }, select: { type: true } });
  const have = new Set(existing.map((d) => d.type));
  const missing = app.scheme.requiredDocuments.filter((t) => !have.has(t));
  if (missing.length === 0) return { created: 0 };
  await db.document.createMany({ data: missing.map((type) => ({ leadId: app.leadId, type })), skipDuplicates: true });
  return { created: missing.length };
}
