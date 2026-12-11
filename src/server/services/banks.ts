import "server-only";
import type { LoanType } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertAdmin, type Actor } from "@/server/policies";
import { BankSchema, BankUpdateSchema, SchemeSchema, type BankInput, type SchemeInput } from "@/features/banks/schemas";

/** Banks with their schemes and application counts (admin console). */
export async function listBanksWithSchemes(actor: Actor) {
  assertAdmin(actor);
  const banks = await db.bank.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { applications: true } },
      schemes: {
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        include: { _count: { select: { applications: true } } },
      },
    },
  });
  const open = await db.loanApplication.groupBy({
    by: ["schemeId"],
    where: { status: { in: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED"] } },
    _count: { _all: true },
  });
  const openMap = new Map(open.map((o) => [o.schemeId, o._count._all]));
  return banks.map((b) => ({
    ...b,
    schemes: b.schemes.map((s) => ({ ...s, openApplications: openMap.get(s.id) ?? 0 })),
  }));
}

/** Active schemes of active banks — used when creating an application (any signed-in user). */
export async function listActiveSchemes() {
  return db.loanScheme.findMany({
    where: { isActive: true, bank: { isActive: true } },
    orderBy: [{ loanType: "asc" }, { interestRateMin: "asc" }],
    select: {
      id: true, name: true, loanType: true, interestRateMin: true, interestRateMax: true, minAmount: true, maxAmount: true,
      minTenureMonths: true, maxTenureMonths: true, processingFeePct: true, requiredDocuments: true,
      bank: { select: { id: true, name: true, code: true } },
    },
  });
}
export type ActiveScheme = Awaited<ReturnType<typeof listActiveSchemes>>[number];

/** Lightweight options for filters. */
export async function bankAndSchemeOptions() {
  const [banks, schemes] = await Promise.all([
    db.bank.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true } }),
    db.loanScheme.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, bankId: true, isActive: true } }),
  ]);
  return { banks, schemes };
}

async function assertBankUnique(name: string, code: string, exceptId?: string) {
  const clash = await db.bank.findFirst({
    where: {
      OR: [{ name: { equals: name, mode: "insensitive" } }, { code }],
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { name: true, code: true },
  });
  if (clash) throw new AppError(clash.code === code ? `Bank code ${code} is already used by ${clash.name}.` : `A bank named ${clash.name} already exists.`);
}

export async function createBank(actor: Actor, raw: BankInput) {
  assertAdmin(actor);
  const input = BankSchema.parse(raw);
  await assertBankUnique(input.name, input.code);
  return db.$transaction(async (tx) => {
    const bank = await tx.bank.create({ data: input });
    await audit(tx, { userId: actor.id, action: "BANK_CREATED", entityType: "BANK", entityId: bank.id, toValue: bank.code });
    return { id: bank.id };
  });
}

export async function updateBank(actor: Actor, raw: BankInput & { id: string }) {
  assertAdmin(actor);
  const { id, ...input } = BankUpdateSchema.parse(raw);
  const bank = await db.bank.findUnique({ where: { id }, select: { id: true } });
  if (!bank) throw new NotFoundError("Bank not found.");
  await assertBankUnique(input.name, input.code, id);
  await db.$transaction(async (tx) => {
    await tx.bank.update({ where: { id }, data: input });
    await audit(tx, { userId: actor.id, action: "BANK_UPDATED", entityType: "BANK", entityId: id });
  });
}

export async function setBankActive(actor: Actor, id: string, active: boolean) {
  assertAdmin(actor);
  const bank = await db.bank.findUnique({ where: { id }, select: { isActive: true } });
  if (!bank) throw new NotFoundError("Bank not found.");
  if (bank.isActive === active) return;
  await db.$transaction(async (tx) => {
    await tx.bank.update({ where: { id }, data: { isActive: active } });
    await audit(tx, {
      userId: actor.id, action: active ? "BANK_ACTIVATED" : "BANK_DEACTIVATED", entityType: "BANK", entityId: id,
      fromValue: String(bank.isActive), toValue: String(active),
    });
  });
}

export async function deleteBank(actor: Actor, id: string) {
  assertAdmin(actor);
  const bank = await db.bank.findUnique({ where: { id }, select: { id: true, code: true, _count: { select: { applications: true, schemes: true } } } });
  if (!bank) throw new NotFoundError("Bank not found.");
  if (bank._count.applications > 0) throw new AppError("This bank has applications — deactivate it instead of deleting.");
  const schemeApps = await db.loanApplication.count({ where: { scheme: { bankId: id } } });
  if (schemeApps > 0) throw new AppError("This bank's schemes have applications — deactivate it instead of deleting.");
  await db.$transaction(async (tx) => {
    await tx.loanScheme.deleteMany({ where: { bankId: id } });
    await tx.bank.delete({ where: { id } });
    await audit(tx, { userId: actor.id, action: "BANK_DELETED", entityType: "BANK", entityId: id, fromValue: bank.code, metadata: { schemesRemoved: bank._count.schemes } });
  });
}

async function assertSchemeNameFree(bankId: string, name: string, exceptId?: string) {
  const clash = await db.loanScheme.findFirst({
    where: { bankId, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new AppError("This bank already has a scheme with that name.");
}

export async function createScheme(actor: Actor, raw: SchemeInput) {
  assertAdmin(actor);
  const input = SchemeSchema.parse(raw);
  const bank = await db.bank.findUnique({ where: { id: input.bankId }, select: { id: true } });
  if (!bank) throw new AppError("Choose a bank.");
  await assertSchemeNameFree(input.bankId, input.name);
  return db.$transaction(async (tx) => {
    const scheme = await tx.loanScheme.create({ data: { ...input, loanType: input.loanType as LoanType } });
    await audit(tx, { userId: actor.id, action: "SCHEME_CREATED", entityType: "SCHEME", entityId: scheme.id, toValue: scheme.name });
    return { id: scheme.id };
  });
}

export async function updateScheme(actor: Actor, raw: SchemeInput & { id: string }) {
  assertAdmin(actor);
  const id = typeof raw.id === "string" && raw.id ? raw.id : null;
  if (!id) throw new AppError("Missing scheme id.");
  const input = SchemeSchema.parse(raw);
  const scheme = await db.loanScheme.findUnique({ where: { id }, select: { id: true, bankId: true, _count: { select: { applications: true } } } });
  if (!scheme) throw new NotFoundError("Scheme not found.");
  if (scheme.bankId !== input.bankId && scheme._count.applications > 0) {
    throw new AppError("A scheme with applications cannot be moved to another bank.");
  }
  await assertSchemeNameFree(input.bankId, input.name, id);
  await db.$transaction(async (tx) => {
    await tx.loanScheme.update({ where: { id }, data: { ...input, loanType: input.loanType as LoanType } });
    await audit(tx, { userId: actor.id, action: "SCHEME_UPDATED", entityType: "SCHEME", entityId: id });
  });
}

export async function setSchemeActive(actor: Actor, id: string, active: boolean) {
  assertAdmin(actor);
  const scheme = await db.loanScheme.findUnique({ where: { id }, select: { isActive: true, bank: { select: { isActive: true, name: true } } } });
  if (!scheme) throw new NotFoundError("Scheme not found.");
  if (active && !scheme.bank.isActive) throw new AppError(`Activate ${scheme.bank.name} first.`);
  if (scheme.isActive === active) return;
  await db.$transaction(async (tx) => {
    await tx.loanScheme.update({ where: { id }, data: { isActive: active } });
    await audit(tx, {
      userId: actor.id, action: active ? "SCHEME_ACTIVATED" : "SCHEME_DEACTIVATED", entityType: "SCHEME", entityId: id,
      fromValue: String(scheme.isActive), toValue: String(active),
    });
  });
}

export async function deleteScheme(actor: Actor, id: string) {
  assertAdmin(actor);
  const scheme = await db.loanScheme.findUnique({ where: { id }, select: { name: true, _count: { select: { applications: true } } } });
  if (!scheme) throw new NotFoundError("Scheme not found.");
  if (scheme._count.applications > 0) throw new AppError("This scheme has applications — deactivate it instead of deleting.");
  await db.$transaction(async (tx) => {
    await tx.loanScheme.delete({ where: { id } });
    await audit(tx, { userId: actor.id, action: "SCHEME_DELETED", entityType: "SCHEME", entityId: id, fromValue: scheme.name });
  });
}
