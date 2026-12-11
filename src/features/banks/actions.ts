"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/banks";
import type { BankInput, SchemeInput } from "./schemas";

export async function createBankAction(input: BankInput) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.createBank(actor, input);
    revalidatePath("/", "layout");
    return res;
  }, "Bank added");
}

export async function updateBankAction(input: BankInput & { id: string }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.updateBank(actor, input);
    revalidatePath("/", "layout");
  }, "Bank updated");
}

export async function setBankActiveAction(id: string, active: boolean) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.setBankActive(actor, id, active);
    revalidatePath("/", "layout");
  }, active ? "Bank activated" : "Bank deactivated");
}

export async function deleteBankAction(id: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.deleteBank(actor, id);
    revalidatePath("/", "layout");
  }, "Bank deleted");
}

export async function createSchemeAction(input: SchemeInput) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.createScheme(actor, input);
    revalidatePath("/", "layout");
    return res;
  }, "Scheme added");
}

export async function updateSchemeAction(input: SchemeInput & { id: string }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.updateScheme(actor, input);
    revalidatePath("/", "layout");
  }, "Scheme updated");
}

export async function setSchemeActiveAction(id: string, active: boolean) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.setSchemeActive(actor, id, active);
    revalidatePath("/", "layout");
  }, active ? "Scheme activated" : "Scheme deactivated");
}

export async function deleteSchemeAction(id: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.deleteScheme(actor, id);
    revalidatePath("/", "layout");
  }, "Scheme deleted");
}
