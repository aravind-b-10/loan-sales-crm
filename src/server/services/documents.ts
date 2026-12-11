import "server-only";
import type { DocumentStatus, DocumentType, Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertAdmin, assertLeadAccess, isAdmin, type Actor } from "@/server/policies";
import { ALLOWED_UPLOAD_TYPES, assertDocumentTransition, validateUpload } from "@/server/workflow/document";
import { SIGNED_URL_TTL_SECONDS, storage } from "@/server/storage";

const DOC_TYPE_SET = new Set<string>([
  "PAN_CARD", "AADHAAR_CARD", "PHOTO", "ADDRESS_PROOF", "BANK_STATEMENT", "SALARY_SLIP", "FORM_16", "ITR",
  "BUSINESS_PROOF", "PROPERTY_PAPERS", "VEHICLE_QUOTATION",
]);

export type DocumentTab = "pending" | "review" | "rejected" | "verified";
export const DOCUMENT_TAB_STATUS: Record<DocumentTab, DocumentStatus> = {
  pending: "PENDING", review: "UPLOADED", rejected: "REJECTED", verified: "VERIFIED",
};

export type DocumentFilters = { tab?: DocumentTab; q?: string; staff?: string; type?: string; page?: number; pageSize?: number };

function buildWhere(actor: Actor, f: DocumentFilters, opts: { ignoreTab?: boolean } = {}): Prisma.DocumentWhereInput {
  const lead: Prisma.LeadWhereInput = {};
  if (!isAdmin(actor)) lead.assignedToId = actor.id;
  else if (f.staff) lead.assignedToId = f.staff;
  if (f.q) {
    const digits = f.q.replace(/\D/g, "");
    lead.OR = [
      { name: { contains: f.q.trim(), mode: "insensitive" } },
      ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
    ];
  }
  const where: Prisma.DocumentWhereInput = { lead };
  if (!opts.ignoreTab && f.tab) where.status = DOCUMENT_TAB_STATUS[f.tab];
  if (f.type && DOC_TYPE_SET.has(f.type)) where.type = f.type as DocumentType;
  return where;
}

const ORDER: Record<DocumentTab, Prisma.DocumentOrderByWithRelationInput[]> = {
  review: [{ uploadedAt: { sort: "asc", nulls: "last" } }],
  pending: [{ createdAt: "asc" }],
  rejected: [{ updatedAt: "desc" }],
  verified: [{ verifiedAt: { sort: "desc", nulls: "last" } }],
};

export async function listDocuments(actor: Actor, f: DocumentFilters) {
  const tab = f.tab ?? "review";
  const pageSize = Math.min(100, Math.max(10, f.pageSize ?? 20));
  const page = Math.max(1, f.page ?? 1);
  const where = buildWhere(actor, { ...f, tab });
  const [total, rows] = await Promise.all([
    db.document.count({ where }),
    db.document.findMany({
      where,
      orderBy: [...ORDER[tab], { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        uploadedBy: { select: { name: true } },
        verifiedBy: { select: { name: true } },
        lead: {
          select: {
            id: true, name: true, phone: true, city: true,
            assignedTo: { select: { id: true, name: true } },
            applications: {
              where: { status: { not: "CLOSED" } },
              orderBy: { createdAt: "desc" },
              select: { id: true, applicationNo: true, status: true, scheme: { select: { name: true, requiredDocuments: true } } },
            },
          },
        },
      },
    }),
  ]);
  return {
    tab,
    total,
    page,
    pageSize,
    rows: rows.map(({ lead, ...d }) => ({
      ...d,
      lead: {
        id: lead.id, name: lead.name, phone: lead.phone, city: lead.city, assignedTo: lead.assignedTo,
        applications: lead.applications
          .filter((a) => a.scheme.requiredDocuments.includes(d.type))
          .map((a) => ({ id: a.id, applicationNo: a.applicationNo, status: a.status, schemeName: a.scheme.name })),
      },
    })),
  };
}
export type DocumentListRow = Awaited<ReturnType<typeof listDocuments>>["rows"][number];

/** Document counts per tab for the current (non-tab) filters. */
export async function documentCounts(actor: Actor, f: DocumentFilters) {
  const where = buildWhere(actor, f, { ignoreTab: true });
  const groups = await db.document.groupBy({ by: ["status"], where, _count: { _all: true } });
  const m = new Map(groups.map((g) => [g.status, g._count._all]));
  return { pending: m.get("PENDING") ?? 0, review: m.get("UPLOADED") ?? 0, rejected: m.get("REJECTED") ?? 0, verified: m.get("VERIFIED") ?? 0 };
}

async function loadForActor(actor: Actor, id: string) {
  const doc = await db.document.findUnique({ where: { id }, include: { lead: { select: { id: true, assignedToId: true, status: true } } } });
  if (!doc) throw new NotFoundError("Document not found.");
  assertLeadAccess(actor, doc.lead);
  return doc;
}

export type UploadFile = { name: string; type: string; bytes: Uint8Array };

export async function uploadDocument(actor: Actor, id: string, file: UploadFile) {
  const doc = await loadForActor(actor, id);
  if (doc.lead.status === "CLOSED") throw new AppError("This lead is closed — documents can no longer be uploaded.");
  const mime = file.type;
  validateUpload(mime, file.bytes.byteLength, file.bytes.subarray(0, 8));
  assertDocumentTransition(actor.role, doc.status, "UPLOADED");

  const ext = ALLOWED_UPLOAD_TYPES[mime]!;
  const now = new Date();
  const key = `leads/${doc.leadId}/${doc.type}-${now.getTime()}.${ext}`;
  const fileName = sanitizeFileName(file.name, `${doc.type.toLowerCase()}.${ext}`);
  await storage().put(key, file.bytes, mime);

  try {
    await db.$transaction(async (tx) => {
      const res = await tx.document.updateMany({
        where: { id: doc.id, status: doc.status },
        data: {
          status: "UPLOADED", storageKey: key, fileName, mimeType: mime, sizeBytes: file.bytes.byteLength,
          uploadedById: actor.id, uploadedAt: now, rejectionReason: null, verifiedById: null, verifiedAt: null,
        },
      });
      if (res.count === 0) throw new AppError("The document changed in the meantime — refresh and try again.", "CONFLICT");
      await audit(tx, {
        userId: actor.id, action: "DOCUMENT_STATUS", entityType: "DOCUMENT", entityId: doc.id, fromValue: doc.status, toValue: "UPLOADED",
        metadata: { reason: null, type: doc.type, leadId: doc.leadId, fileName, sizeBytes: file.bytes.byteLength, replaced: doc.storageKey ? true : false },
      });
    });
  } catch (err) {
    await storage().remove(key).catch(() => undefined);
    throw err;
  }
  if (doc.storageKey && doc.storageKey !== key && !doc.storageKey.startsWith("seed/")) {
    await storage().remove(doc.storageKey).catch((e) => console.error("[documents] could not remove old file", e));
  }
  return { id: doc.id, status: "UPLOADED" as const, fileName, uploadedAt: now };
}

function sanitizeFileName(name: string, fallback: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[^\w.\- ()]+/g, "_").trim().slice(0, 120);
  return clean || fallback;
}

export async function verifyDocument(actor: Actor, id: string) {
  assertAdmin(actor);
  const doc = await loadForActor(actor, id);
  assertDocumentTransition(actor.role, doc.status, "VERIFIED");
  if (!doc.storageKey) throw new AppError("There is no file to verify.");
  await db.$transaction(async (tx) => {
    const res = await tx.document.updateMany({
      where: { id, status: doc.status },
      data: { status: "VERIFIED", verifiedById: actor.id, verifiedAt: new Date(), rejectionReason: null },
    });
    if (res.count === 0) throw new AppError("The document changed in the meantime — refresh and try again.", "CONFLICT");
    await audit(tx, {
      userId: actor.id, action: "DOCUMENT_STATUS", entityType: "DOCUMENT", entityId: id, fromValue: doc.status, toValue: "VERIFIED",
      metadata: { reason: null, type: doc.type, leadId: doc.leadId },
    });
  });
}

export async function rejectDocument(actor: Actor, id: string, reasonRaw: string) {
  assertAdmin(actor);
  const reason = (reasonRaw ?? "").trim().slice(0, 300);
  const doc = await loadForActor(actor, id);
  assertDocumentTransition(actor.role, doc.status, "REJECTED", { reason });
  await db.$transaction(async (tx) => {
    const res = await tx.document.updateMany({
      where: { id, status: doc.status },
      data: { status: "REJECTED", rejectionReason: reason, verifiedById: null, verifiedAt: null },
    });
    if (res.count === 0) throw new AppError("The document changed in the meantime — refresh and try again.", "CONFLICT");
    await audit(tx, {
      userId: actor.id, action: "DOCUMENT_STATUS", entityType: "DOCUMENT", entityId: id, fromValue: doc.status, toValue: "REJECTED",
      metadata: { reason, type: doc.type, leadId: doc.leadId },
    });
  });
}

/** A fresh, short-lived URL to the stored file — only after the access check. */
export async function documentViewUrl(actor: Actor, id: string) {
  const doc = await loadForActor(actor, id);
  if (!doc.storageKey) throw new NotFoundError("No file has been uploaded for this document yet.");
  return storage().signedUrl(doc.storageKey, SIGNED_URL_TTL_SECONDS);
}
