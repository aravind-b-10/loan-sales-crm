import { AppError, ForbiddenError } from "../errors";
import type { Role } from "../policies";

export const DOCUMENT_STATUSES = ["PENDING", "UPLOADED", "VERIFIED", "REJECTED"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** PENDING > UPLOADED > VERIFIED / REJECTED; REJECTED > UPLOADED (re-upload). UPLOADED may be replaced before review. */
export const DOCUMENT_TRANSITIONS: Record<DocumentStatus, readonly DocumentStatus[]> = {
  PENDING: ["UPLOADED"],
  UPLOADED: ["UPLOADED", "VERIFIED", "REJECTED"],
  VERIFIED: [],
  REJECTED: ["UPLOADED"],
};

export function canTransitionDocument(from: DocumentStatus, to: DocumentStatus): boolean {
  return DOCUMENT_TRANSITIONS[from].includes(to);
}

export function assertDocumentTransition(
  role: Role,
  from: DocumentStatus,
  to: DocumentStatus,
  opts: { reason?: string | null } = {},
): void {
  if ((to === "VERIFIED" || to === "REJECTED") && role !== "ADMIN") {
    throw new ForbiddenError("Only an admin can verify or reject documents.");
  }
  if (!canTransitionDocument(from, to)) {
    if (from === "VERIFIED") throw new AppError("This document is already verified.");
    throw new AppError(`Document cannot move from ${from} to ${to}.`);
  }
  if (to === "REJECTED" && !opts.reason?.trim()) {
    throw new AppError("A rejection reason is required.");
  }
}

export const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** Validates mime type, size and the real file signature (magic bytes). */
export function validateUpload(mime: string, size: number, head: Uint8Array): void {
  if (!ALLOWED_UPLOAD_TYPES[mime]) throw new AppError("Only PDF, JPG or PNG files are allowed.");
  if (size <= 0) throw new AppError("The file is empty.");
  if (size > MAX_UPLOAD_BYTES) throw new AppError("File is larger than 4 MB.");
  const sig = Array.from(head.slice(0, 8));
  const isPdf = sig[0] === 0x25 && sig[1] === 0x50 && sig[2] === 0x44 && sig[3] === 0x46;
  const isJpg = sig[0] === 0xff && sig[1] === 0xd8 && sig[2] === 0xff;
  const isPng = sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47;
  const ok = (mime === "application/pdf" && isPdf) || (mime === "image/jpeg" && isJpg) || (mime === "image/png" && isPng);
  if (!ok) throw new AppError("The file contents do not match its type.");
}
