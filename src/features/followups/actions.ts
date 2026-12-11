"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/followups";

export async function rescheduleFollowUpAction(input: { id: string; dueAt: string; note?: string }) {
  return runAction(async () => {
    const actor = await requireUser();
    await svc.rescheduleFollowUp(actor, input);
    revalidatePath("/", "layout");
  }, "Follow-up rescheduled");
}

export async function completeFollowUpAction(id: string) {
  return runAction(async () => {
    const actor = await requireUser();
    await svc.completeFollowUp(actor, id);
    revalidatePath("/", "layout");
  }, "Follow-up marked done");
}

export async function cancelFollowUpAction(id: string) {
  return runAction(async () => {
    const actor = await requireUser();
    await svc.cancelFollowUp(actor, id);
    revalidatePath("/", "layout");
  }, "Follow-up cancelled");
}
