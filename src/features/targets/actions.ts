"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/targets";

function refresh() {
  revalidatePath("/admin/targets");
  revalidatePath("/admin");
}

export async function setDefaultTargetAction(userId: string, target: number) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.setDefaultTarget(actor, userId, target);
    refresh();
  }, "Default target saved");
}

export async function setDateTargetAction(userId: string, date: string, target: number) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.setDateTarget(actor, userId, date, target);
    refresh();
  }, "Target set for this date");
}

export async function clearDateTargetAction(userId: string, date: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.clearDateTarget(actor, userId, date);
    refresh();
  }, "Override removed — default target applies");
}

export async function bulkSetDefaultAction(target: number) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.bulkSetDefault(actor, target);
    refresh();
    return res;
  });
}
