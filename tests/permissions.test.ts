import { describe, expect, it } from "vitest";
import {
  applicationScope, assertAdmin, assertApplicationAccess, assertFollowUpAccess, assertLeadAccess,
  canAccessLead, documentScope, leadScope, ownedScope, type Actor,
} from "@/server/policies";
import { ForbiddenError } from "@/server/errors";
import { assertDocumentTransition } from "@/server/workflow/document";
import { assertApplicationTransition } from "@/server/workflow/application";

const admin: Actor = { id: "admin-1", role: "ADMIN" };
const staffA: Actor = { id: "staff-a", role: "STAFF" };
const staffB: Actor = { id: "staff-b", role: "STAFF" };

describe("query scoping", () => {
  it("admin sees everything", () => {
    expect(leadScope(admin)).toEqual({});
    expect(applicationScope(admin)).toEqual({});
    expect(documentScope(admin)).toEqual({});
    expect(ownedScope(admin)).toEqual({});
  });
  it("staff are restricted to their own records", () => {
    expect(leadScope(staffA)).toEqual({ assignedToId: "staff-a" });
    expect(applicationScope(staffA)).toEqual({ ownerId: "staff-a" });
    expect(documentScope(staffA)).toEqual({ lead: { assignedToId: "staff-a" } });
    expect(ownedScope(staffA)).toEqual({ userId: "staff-a" });
  });
});

describe("record access", () => {
  it("staff can open only leads assigned to them", () => {
    expect(canAccessLead(staffA, { assignedToId: "staff-a" })).toBe(true);
    expect(canAccessLead(staffA, { assignedToId: "staff-b" })).toBe(false);
    expect(canAccessLead(staffA, { assignedToId: null })).toBe(false);
    expect(() => assertLeadAccess(staffB, { assignedToId: "staff-a" })).toThrow(ForbiddenError);
    expect(() => assertLeadAccess(admin, { assignedToId: "staff-a" })).not.toThrow();
  });
  it("staff can act only on their own applications and follow-ups", () => {
    expect(() => assertApplicationAccess(staffA, { ownerId: "staff-a" })).not.toThrow();
    expect(() => assertApplicationAccess(staffA, { ownerId: "staff-b" })).toThrow(ForbiddenError);
    expect(() => assertFollowUpAccess(staffB, { userId: "staff-a" })).toThrow(ForbiddenError);
    expect(() => assertFollowUpAccess(admin, { userId: "staff-a" })).not.toThrow();
  });
  it("admin-only operations reject staff", () => {
    expect(() => assertAdmin(staffA)).toThrow(ForbiddenError);
    expect(() => assertAdmin(admin)).not.toThrow();
  });
  it("only admins verify or reject documents", () => {
    expect(() => assertDocumentTransition("STAFF", "UPLOADED", "VERIFIED")).toThrow(ForbiddenError);
    expect(() => assertDocumentTransition("STAFF", "UPLOADED", "REJECTED", { reason: "blurred" })).toThrow(ForbiddenError);
    expect(() => assertDocumentTransition("ADMIN", "UPLOADED", "VERIFIED")).not.toThrow();
  });
  it("staff cannot approve, reject or disburse applications", () => {
    const base = { missingDocuments: [], approvedAmount: 100000, interestRate: 10, disbursedAmount: 100000, currentApprovedAmount: 100000, reason: "x" };
    expect(() => assertApplicationTransition({ ...base, role: "STAFF", from: "UNDER_REVIEW", to: "APPROVED" })).toThrow(ForbiddenError);
    expect(() => assertApplicationTransition({ ...base, role: "STAFF", from: "UNDER_REVIEW", to: "REJECTED" })).toThrow(ForbiddenError);
    expect(() => assertApplicationTransition({ ...base, role: "STAFF", from: "APPROVED", to: "DISBURSED" })).toThrow(ForbiddenError);
    expect(() => assertApplicationTransition({ ...base, role: "STAFF", from: "DOCUMENTS_PENDING", to: "SUBMITTED_TO_BANK" })).not.toThrow();
    expect(() => assertApplicationTransition({ ...base, role: "ADMIN", from: "UNDER_REVIEW", to: "APPROVED" })).not.toThrow();
  });
});
