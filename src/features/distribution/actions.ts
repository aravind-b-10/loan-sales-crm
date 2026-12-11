"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/distribution";

export async function assignLeadsAction(leadIds: string[], staffId: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.assignLeadsManually(actor, leadIds, staffId);
    revalidatePath("/", "layout");
    return res;
  });
}

export async function previewDistributionAction(opts: { count?: number; staffIds?: string[] }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    return svc.previewDistribution(actor, opts);
  });
}

export async function autoDistributeAction(opts: { count?: number; staffIds?: string[] }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.autoDistribute(actor, opts);
    revalidatePath("/", "layout");
    return res;
  });
}

export async function reassignUnworkedAction(opts: { fromStaffIds: string[]; toStaffIds?: string[]; olderThanHours?: number }) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const res = await svc.reassignUnworked(actor, opts);
    revalidatePath("/", "layout");
    return res;
  });
}
