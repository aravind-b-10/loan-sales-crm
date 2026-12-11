"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/employees";
import type { EmployeeCreateInput, EmployeeUpdateInput } from "./schemas";

export async function createEmployeeAction(input: EmployeeCreateInput) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.createEmployee(actor, input);
    revalidatePath("/", "layout");
    return res;
  }, "Employee created");
}

export async function updateEmployeeAction(input: EmployeeUpdateInput) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.updateEmployee(actor, input);
    revalidatePath("/", "layout");
  }, "Employee updated");
}

export async function setEmployeeActiveAction(id: string, active: boolean) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.setEmployeeActive(actor, id, active);
    revalidatePath("/", "layout");
  }, active ? "Employee re-activated" : "Employee deactivated — signed out everywhere");
}

export async function resetPasswordAction(id: string, password: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.resetEmployeePassword(actor, { id, password });
  }, "Password reset — existing sessions signed out");
}
