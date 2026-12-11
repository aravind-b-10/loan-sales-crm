import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export type AuditEntry = {
  userId: string | null;
  action: string;
  entityType: "LEAD" | "DOCUMENT" | "APPLICATION" | "USER" | "BANK" | "SCHEME" | "TARGET" | "FOLLOW_UP";
  entityId: string;
  fromValue?: string | null;
  toValue?: string | null;
  metadata?: Prisma.InputJsonValue;
};

export function audit(tx: Tx, e: AuditEntry) {
  return tx.auditLog.create({ data: { ...e, fromValue: e.fromValue ?? null, toValue: e.toValue ?? null } });
}

export function auditMany(tx: Tx, entries: AuditEntry[]) {
  if (entries.length === 0) return Promise.resolve({ count: 0 });
  return tx.auditLog.createMany({
    data: entries.map((e) => ({ ...e, fromValue: e.fromValue ?? null, toValue: e.toValue ?? null })),
  });
}
