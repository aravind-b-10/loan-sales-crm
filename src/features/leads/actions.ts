"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/leads";
import { autoDistribute } from "@/server/services/distribution";
import type { LeadInput } from "./schemas";

export async function createLeadAction(input: LeadInput & { assignedToId?: string | null }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.createLead(actor, input);
    revalidatePath("/", "layout");
    return res;
  }, "Lead added");
}

export async function updateLeadAction(input: LeadInput & { id: string }) {
  return runAction(async () => {
    const actor = await requireUser();
    await svc.updateLead(actor, input);
    revalidatePath("/", "layout");
  }, "Lead updated");
}

export async function closeLeadAction(id: string, reason: string) {
  return runAction(async () => {
    const actor = await requireUser();
    await svc.closeLead(actor, id, reason);
    revalidatePath("/", "layout");
  }, "Lead closed");
}

export async function deleteLeadAction(id: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.deleteLead(actor, id);
    revalidatePath("/", "layout");
  }, "Lead deleted");
}

export async function checkExistingPhonesAction(phones: string[]) {
  return runAction(async () => {
    const actor = await requireAdmin();
    return svc.findExistingPhones(actor, phones);
  });
}

export async function importLeadsAction(rows: LeadInput[], opts: { autoAssign?: boolean; source?: string }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.importLeads(actor, rows, opts);
    let distributed = 0;
    if (opts.autoAssign && res.insertedIds.length) {
      distributed = (await autoDistribute(actor, { leadIds: res.insertedIds })).assigned;
    }
    revalidatePath("/", "layout");
    return { imported: res.imported, invalid: res.invalid, duplicates: res.duplicates, problems: res.problems, distributed };
  });
}
