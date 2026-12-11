import { AppError, ForbiddenError } from "../errors";
import type { Role } from "../policies";

export const APPLICATION_STATUSES = [
  "DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "REJECTED", "DISBURSED", "CLOSED",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** DOCUMENTS_PENDING > SUBMITTED_TO_BANK > UNDER_REVIEW > APPROVED / REJECTED > DISBURSED > CLOSED */
export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  DOCUMENTS_PENDING: ["SUBMITTED_TO_BANK", "CLOSED"],
  SUBMITTED_TO_BANK: ["UNDER_REVIEW", "CLOSED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["DISBURSED", "CLOSED"],
  REJECTED: ["CLOSED"],
  DISBURSED: ["CLOSED"],
  CLOSED: [],
};

/** Transitions staff may perform on their own applications; everything else is admin-only. */
const STAFF_ALLOWED: Array<[ApplicationStatus, ApplicationStatus]> = [
  ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK"],
  ["SUBMITTED_TO_BANK", "UNDER_REVIEW"],
];

export function canTransitionApplication(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return APPLICATION_TRANSITIONS[from].includes(to);
}

export function allowedApplicationTransitions(role: Role, from: ApplicationStatus): ApplicationStatus[] {
  return APPLICATION_TRANSITIONS[from].filter(
    (to) => role === "ADMIN" || STAFF_ALLOWED.some(([f, t]) => f === from && t === to),
  );
}

export type TransitionContext = {
  role: Role;
  from: ApplicationStatus;
  to: ApplicationStatus;
  /** Required-document check for submission. */
  missingDocuments: string[];
  approvedAmount?: number | null;
  interestRate?: number | null;
  disbursedAmount?: number | null;
  currentApprovedAmount?: number | null;
  schemeMaxAmount?: number;
  reason?: string | null;
};

export function assertApplicationTransition(ctx: TransitionContext): void {
  const { role, from, to } = ctx;
  if (!canTransitionApplication(from, to)) {
    throw new AppError(`Application cannot move from ${label(from)} to ${label(to)}.`);
  }
  if (!allowedApplicationTransitions(role, from).includes(to)) {
    throw new ForbiddenError(`Only an admin can move an application to ${label(to)}.`);
  }
  if (to === "SUBMITTED_TO_BANK" && ctx.missingDocuments.length > 0) {
    throw new AppError(`All required documents must be verified first. Not verified: ${ctx.missingDocuments.map(label).join(", ")}.`);
  }
  if (to === "APPROVED") {
    if (!ctx.approvedAmount || ctx.approvedAmount <= 0) throw new AppError("Enter the approved amount.");
    if (ctx.schemeMaxAmount && ctx.approvedAmount > ctx.schemeMaxAmount) throw new AppError("Approved amount exceeds the scheme maximum.");
    if (!ctx.interestRate || ctx.interestRate <= 0 || ctx.interestRate > 60) throw new AppError("Enter a valid interest rate.");
  }
  if (to === "REJECTED" && !ctx.reason?.trim()) throw new AppError("A rejection reason is required.");
  if (to === "DISBURSED") {
    if (!ctx.disbursedAmount || ctx.disbursedAmount <= 0) throw new AppError("Enter the disbursed amount.");
    if (ctx.currentApprovedAmount && ctx.disbursedAmount > ctx.currentApprovedAmount) {
      throw new AppError("Disbursed amount cannot exceed the approved amount.");
    }
  }
  if (to === "CLOSED" && (from === "DOCUMENTS_PENDING" || from === "SUBMITTED_TO_BANK" || from === "APPROVED") && !ctx.reason?.trim()) {
    throw new AppError("Give a reason for closing this application early.");
  }
}

function label(s: string) {
  return s.toLowerCase().replace(/_/g, " ");
}

export const OPEN_APPLICATION_STATUSES: ApplicationStatus[] = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED"];
