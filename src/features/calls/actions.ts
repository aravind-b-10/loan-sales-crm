"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/calls";

const ExcludeSchema = z.array(z.string().min(1).max(64)).max(300).default([]);

export async function logCallAction(input: svc.LogCallInput, exclude: string[] = []) {
  return runAction(async () => {
    const actor = await requireStaff();
    const res = await svc.logCall(actor, input, { exclude: ExcludeSchema.parse(exclude) });
    revalidatePath("/", "layout");
    return res;
  });
}

/** Next lead in the staff member's queue, skipping the given ids. */
export async function nextLeadAction(exclude: string[] = []) {
  return runAction(async () => {
    const actor = await requireStaff();
    return svc.nextLeadToCall(actor, ExcludeSchema.parse(exclude));
  });
}
