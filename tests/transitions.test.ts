import { describe, expect, it } from "vitest";
import { AppError, ForbiddenError } from "@/server/errors";
import { assertLeadTransition, canTransitionLead, leadStatusPathForCall } from "@/server/workflow/lead";
import { assertDocumentTransition, canTransitionDocument, validateUpload } from "@/server/workflow/document";
import { allowedApplicationTransitions, assertApplicationTransition, canTransitionApplication } from "@/server/workflow/application";
import { istDateKey, istDayRange, istRangeFromKey, parseIstDateTimeLocal } from "@/server/time";

describe("lead workflow", () => {
  it("follows NEW > ASSIGNED > CONTACTED > outcome > CONVERTED/CLOSED", () => {
    expect(canTransitionLead("NEW", "ASSIGNED")).toBe(true);
    expect(canTransitionLead("ASSIGNED", "CONTACTED")).toBe(true);
    expect(canTransitionLead("CONTACTED", "INTERESTED")).toBe(true);
    expect(canTransitionLead("INTERESTED", "CONVERTED")).toBe(true);
    expect(canTransitionLead("CONVERTED", "CLOSED")).toBe(true);
  });
  it("blocks skipping steps and leaving terminal states", () => {
    expect(canTransitionLead("NEW", "INTERESTED")).toBe(false);
    expect(canTransitionLead("ASSIGNED", "CONVERTED")).toBe(false);
    expect(canTransitionLead("NOT_INTERESTED", "CONVERTED")).toBe(false);
    expect(canTransitionLead("CLOSED", "ASSIGNED")).toBe(false);
    expect(() => assertLeadTransition("CONVERTED", "INTERESTED")).toThrow(AppError);
  });
  it("derives the status path from a logged call", () => {
    expect(leadStatusPathForCall("ASSIGNED", { outcome: "NO_ANSWER", hasFollowUp: false })).toEqual(["CONTACTED"]);
    expect(leadStatusPathForCall("ASSIGNED", { outcome: "CONNECTED", disposition: "INTERESTED", hasFollowUp: false })).toEqual(["CONTACTED", "INTERESTED"]);
    expect(leadStatusPathForCall("CONTACTED", { outcome: "CALLBACK", hasFollowUp: true })).toEqual(["FOLLOW_UP"]);
    expect(leadStatusPathForCall("FOLLOW_UP", { outcome: "CONNECTED", disposition: "NOT_INTERESTED", hasFollowUp: false })).toEqual(["NOT_INTERESTED"]);
    expect(leadStatusPathForCall("CONTACTED", { outcome: "WRONG_NUMBER", hasFollowUp: false })).toEqual(["CLOSED"]);
    expect(leadStatusPathForCall("CONTACTED", { outcome: "BUSY", hasFollowUp: false })).toEqual([]);
    expect(leadStatusPathForCall("CONVERTED", { outcome: "CONNECTED", hasFollowUp: false })).toEqual([]);
  });
  it("rejects incomplete or impossible call logs", () => {
    expect(() => leadStatusPathForCall("ASSIGNED", { outcome: "CONNECTED", hasFollowUp: false })).toThrow(/responded/);
    expect(() => leadStatusPathForCall("CONTACTED", { outcome: "CALLBACK", hasFollowUp: false })).toThrow(/follow-up/);
    expect(() => leadStatusPathForCall("CLOSED", { outcome: "NO_ANSWER", hasFollowUp: false })).toThrow(/closed/);
    expect(() => leadStatusPathForCall("NEW", { outcome: "NO_ANSWER", hasFollowUp: false })).toThrow(/Assign/);
  });
});

describe("document workflow", () => {
  it("allows upload, review and re-upload after rejection", () => {
    expect(canTransitionDocument("PENDING", "UPLOADED")).toBe(true);
    expect(canTransitionDocument("UPLOADED", "VERIFIED")).toBe(true);
    expect(canTransitionDocument("UPLOADED", "REJECTED")).toBe(true);
    expect(canTransitionDocument("REJECTED", "UPLOADED")).toBe(true);
  });
  it("blocks invalid moves", () => {
    expect(canTransitionDocument("PENDING", "VERIFIED")).toBe(false);
    expect(canTransitionDocument("VERIFIED", "UPLOADED")).toBe(false);
    expect(canTransitionDocument("REJECTED", "VERIFIED")).toBe(false);
  });
  it("requires a rejection reason", () => {
    expect(() => assertDocumentTransition("ADMIN", "UPLOADED", "REJECTED")).toThrow(/reason/);
    expect(() => assertDocumentTransition("ADMIN", "UPLOADED", "REJECTED", { reason: "   " })).toThrow(/reason/);
    expect(() => assertDocumentTransition("ADMIN", "UPLOADED", "REJECTED", { reason: "Blurred" })).not.toThrow();
  });
  it("validates file type, size and magic bytes", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(() => validateUpload("application/pdf", 1000, pdf)).not.toThrow();
    expect(() => validateUpload("image/png", 1000, png)).not.toThrow();
    expect(() => validateUpload("image/gif", 1000, png)).toThrow(/PDF, JPG or PNG/);
    expect(() => validateUpload("application/pdf", 5 * 1024 * 1024, pdf)).toThrow(/4 MB/);
    expect(() => validateUpload("application/pdf", 1000, png)).toThrow(/do not match/);
  });
});

describe("application workflow", () => {
  const ok = { missingDocuments: [] as string[], role: "ADMIN" as const };
  it("follows DOCUMENTS_PENDING > SUBMITTED > UNDER_REVIEW > APPROVED > DISBURSED > CLOSED", () => {
    expect(canTransitionApplication("DOCUMENTS_PENDING", "SUBMITTED_TO_BANK")).toBe(true);
    expect(canTransitionApplication("SUBMITTED_TO_BANK", "UNDER_REVIEW")).toBe(true);
    expect(canTransitionApplication("UNDER_REVIEW", "APPROVED")).toBe(true);
    expect(canTransitionApplication("UNDER_REVIEW", "REJECTED")).toBe(true);
    expect(canTransitionApplication("APPROVED", "DISBURSED")).toBe(true);
    expect(canTransitionApplication("DISBURSED", "CLOSED")).toBe(true);
  });
  it("blocks invalid transitions", () => {
    expect(canTransitionApplication("DOCUMENTS_PENDING", "APPROVED")).toBe(false);
    expect(canTransitionApplication("REJECTED", "DISBURSED")).toBe(false);
    expect(canTransitionApplication("CLOSED", "UNDER_REVIEW")).toBe(false);
    expect(() => assertApplicationTransition({ ...ok, from: "SUBMITTED_TO_BANK", to: "DISBURSED", disbursedAmount: 1 })).toThrow(AppError);
  });
  it("cannot be submitted until every required document is verified", () => {
    expect(() => assertApplicationTransition({ ...ok, role: "STAFF", from: "DOCUMENTS_PENDING", to: "SUBMITTED_TO_BANK", missingDocuments: ["PAN_CARD"] })).toThrow(/verified/);
  });
  it("validates approval, rejection and disbursal details", () => {
    expect(() => assertApplicationTransition({ ...ok, from: "UNDER_REVIEW", to: "APPROVED", interestRate: 10 })).toThrow(/approved amount/);
    expect(() => assertApplicationTransition({ ...ok, from: "UNDER_REVIEW", to: "APPROVED", approvedAmount: 9_000_000, interestRate: 10, schemeMaxAmount: 5_000_000 })).toThrow(/maximum/);
    expect(() => assertApplicationTransition({ ...ok, from: "UNDER_REVIEW", to: "REJECTED" })).toThrow(/reason/);
    expect(() => assertApplicationTransition({ ...ok, from: "APPROVED", to: "DISBURSED", disbursedAmount: 600_000, currentApprovedAmount: 500_000 })).toThrow(/exceed/);
  });
  it("exposes only staff-permitted next steps to staff", () => {
    expect(allowedApplicationTransitions("STAFF", "DOCUMENTS_PENDING")).toEqual(["SUBMITTED_TO_BANK"]);
    expect(allowedApplicationTransitions("STAFF", "UNDER_REVIEW")).toEqual([]);
    expect(allowedApplicationTransitions("ADMIN", "UNDER_REVIEW")).toEqual(["APPROVED", "REJECTED"]);
  });
  it("rejects staff even when the move is otherwise valid", () => {
    expect(() => assertApplicationTransition({ ...ok, role: "STAFF", from: "DISBURSED", to: "CLOSED" })).toThrow(ForbiddenError);
  });
});

describe("Asia/Kolkata day boundaries", () => {
  it("rolls over at IST midnight, not UTC midnight", () => {
    // 2026-03-10 19:00 UTC = 2026-03-11 00:30 IST
    expect(istDateKey(new Date("2026-03-10T19:00:00Z"))).toBe("2026-03-11");
    expect(istDateKey(new Date("2026-03-10T18:29:59Z"))).toBe("2026-03-10");
    const { start, end } = istDayRange(new Date("2026-03-10T19:00:00Z"));
    expect(start.toISOString()).toBe("2026-03-10T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-03-11T18:30:00.000Z");
    expect(istRangeFromKey("2026-03-11").start.toISOString()).toBe("2026-03-10T18:30:00.000Z");
  });
  it("parses datetime-local input as IST", () => {
    expect(parseIstDateTimeLocal("2026-03-11T10:00")?.toISOString()).toBe("2026-03-11T04:30:00.000Z");
    expect(parseIstDateTimeLocal("nonsense")).toBeNull();
  });
});
