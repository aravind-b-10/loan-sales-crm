import "server-only";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/auth/password";
import { AppError, NotFoundError } from "@/server/errors";
import { assertAdmin, type Actor } from "@/server/policies";
import { istDayRange } from "@/server/time";
import {
  EmployeeCreateSchema, EmployeeUpdateSchema, ResetPasswordSchema,
  type EmployeeCreateInput, type EmployeeUpdateInput,
} from "@/features/employees/schemas";

export async function listEmployees(actor: Actor, opts: { q?: string; status?: "active" | "inactive" | "all" } = {}) {
  assertAdmin(actor);
  const { start, end } = istDayRange();
  const users = await db.user.findMany({
    where: {
      ...(opts.status === "active" ? { isActive: true } : opts.status === "inactive" ? { isActive: false } : {}),
      ...(opts.q ? { OR: [{ name: { contains: opts.q, mode: "insensitive" } }, { email: { contains: opts.q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ role: "asc" }, { isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, phone: true, role: true, isActive: true, defaultDailyTarget: true, lastLoginAt: true, createdAt: true },
  });
  const ids = users.map((u) => u.id);
  const [callsToday, openLeads] = await Promise.all([
    db.callLog.groupBy({ by: ["userId"], where: { userId: { in: ids }, calledAt: { gte: start, lt: end } }, _count: { _all: true } }),
    db.lead.groupBy({
      by: ["assignedToId"],
      where: { assignedToId: { in: ids }, status: { in: ["ASSIGNED", "CONTACTED", "INTERESTED", "FOLLOW_UP"] } },
      _count: { _all: true },
    }),
  ]);
  const callMap = new Map(callsToday.map((c) => [c.userId, c._count._all]));
  const leadMap = new Map(openLeads.map((c) => [c.assignedToId, c._count._all]));
  return users.map((u) => ({ ...u, callsToday: callMap.get(u.id) ?? 0, openLeads: leadMap.get(u.id) ?? 0 }));
}

export async function createEmployee(actor: Actor, raw: EmployeeCreateInput) {
  assertAdmin(actor);
  const input = EmployeeCreateSchema.parse(raw);
  const exists = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw new AppError("An employee with this email already exists.");
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name, email: input.email, phone: input.phone ?? null, role: input.role,
        defaultDailyTarget: input.defaultDailyTarget, passwordHash: await hashPassword(input.password),
      },
    });
    await audit(tx, { userId: actor.id, action: "USER_CREATED", entityType: "USER", entityId: user.id, toValue: input.role });
    return { id: user.id };
  });
}

export async function updateEmployee(actor: Actor, raw: EmployeeUpdateInput) {
  assertAdmin(actor);
  const input = EmployeeUpdateSchema.parse(raw);
  const user = await db.user.findUnique({ where: { id: input.id } });
  if (!user) throw new NotFoundError("Employee not found.");
  if (user.id === actor.id && input.role !== "ADMIN") throw new AppError("You cannot remove your own admin role.");
  const clash = await db.user.findFirst({ where: { email: input.email, NOT: { id: input.id } }, select: { id: true } });
  if (clash) throw new AppError("Another employee already uses this email.");
  const roleChanged = user.role !== input.role;
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: input.id },
      data: {
        name: input.name, email: input.email, phone: input.phone ?? null, role: input.role,
        defaultDailyTarget: input.defaultDailyTarget,
        // A role change must take effect immediately → revoke existing sessions.
        ...(roleChanged ? { tokenVersion: { increment: 1 } } : {}),
      },
    });
    await audit(tx, {
      userId: actor.id, action: "USER_UPDATED", entityType: "USER", entityId: input.id,
      fromValue: roleChanged ? user.role : null, toValue: roleChanged ? input.role : null,
    });
  });
}

export async function setEmployeeActive(actor: Actor, id: string, active: boolean) {
  assertAdmin(actor);
  if (id === actor.id && !active) throw new AppError("You cannot deactivate your own account.");
  const user = await db.user.findUnique({ where: { id }, select: { id: true, isActive: true } });
  if (!user) throw new NotFoundError("Employee not found.");
  if (user.isActive === active) return;
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      // Deactivation bumps tokenVersion so any open session is rejected on its next request.
      data: { isActive: active, ...(active ? {} : { tokenVersion: { increment: 1 } }) },
    });
    await audit(tx, {
      userId: actor.id, action: active ? "USER_ACTIVATED" : "USER_DEACTIVATED", entityType: "USER", entityId: id,
      fromValue: String(user.isActive), toValue: String(active),
    });
  });
}

export async function resetEmployeePassword(actor: Actor, raw: { id: string; password: string }) {
  assertAdmin(actor);
  const input = ResetPasswordSchema.parse(raw);
  const user = await db.user.findUnique({ where: { id: input.id }, select: { id: true } });
  if (!user) throw new NotFoundError("Employee not found.");
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: input.id },
      data: { passwordHash: await hashPassword(input.password), tokenVersion: { increment: 1 } },
    });
    await audit(tx, { userId: actor.id, action: "USER_PASSWORD_RESET", entityType: "USER", entityId: input.id });
  });
}

export async function listActiveStaff() {
  return db.user.findMany({ where: { role: "STAFF", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export async function listAllStaff() {
  return db.user.findMany({ where: { role: "STAFF" }, orderBy: [{ isActive: "desc" }, { name: "asc" }], select: { id: true, name: true, isActive: true } });
}
