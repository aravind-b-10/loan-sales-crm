/**
 * Pure authorization rules. Every service calls these before reading or writing,
 * so the same rules protect the desktop portal, the mobile portal and route handlers.
 */
import { ForbiddenError } from "./errors";

export type Role = "ADMIN" | "STAFF";
export type Actor = { id: string; role: Role };

export const isAdmin = (a: Actor) => a.role === "ADMIN";

export function assertAdmin(a: Actor): void {
  if (!isAdmin(a)) throw new ForbiddenError("Admin access required.");
}

/** Prisma `where` fragment restricting leads to what the actor may see. */
export function leadScope(a: Actor): { assignedToId?: string } {
  return isAdmin(a) ? {} : { assignedToId: a.id };
}

/** Prisma `where` fragment restricting applications to what the actor may see. */
export function applicationScope(a: Actor): { ownerId?: string } {
  return isAdmin(a) ? {} : { ownerId: a.id };
}

/** Prisma `where` fragment restricting documents to what the actor may see. */
export function documentScope(a: Actor): { lead?: { assignedToId: string } } {
  return isAdmin(a) ? {} : { lead: { assignedToId: a.id } };
}

/** Prisma `where` fragment for follow-ups / call logs (owned by a user). */
export function ownedScope(a: Actor): { userId?: string } {
  return isAdmin(a) ? {} : { userId: a.id };
}

export function canAccessLead(a: Actor, lead: { assignedToId: string | null }): boolean {
  return isAdmin(a) || (lead.assignedToId !== null && lead.assignedToId === a.id);
}

export function assertLeadAccess(a: Actor, lead: { assignedToId: string | null }): void {
  if (!canAccessLead(a, lead)) throw new ForbiddenError("This lead is not assigned to you.");
}

export function assertApplicationAccess(a: Actor, app: { ownerId: string }): void {
  if (!isAdmin(a) && app.ownerId !== a.id) throw new ForbiddenError("This application is not yours.");
}

export function assertFollowUpAccess(a: Actor, f: { userId: string }): void {
  if (!isAdmin(a) && f.userId !== a.id) throw new ForbiddenError("This follow-up is not yours.");
}
