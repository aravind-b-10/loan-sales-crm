"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/applications";
import type { CreateApplicationInput, TransitionInput } from "./schemas";

export async function createApplicationAction(input: CreateApplicationInput) {
  return runAction(async () => {
    const actor = await requireUser();
    const res = await svc.createApplication(actor, input);
    revalidatePath("/", "layout");
    return res;
  });
}

export async function transitionApplicationAction(input: TransitionInput) {
  return runAction(async () => {
    const actor = await requireUser();
    const res = await svc.transitionApplication(actor, input);
    revalidatePath("/", "layout");
    return res;
  });
}

export async function requestApplicationDocumentsAction(id: string) {
  return runAction(async () => {
    const actor = await requireUser();
    const res = await svc.requestApplicationDocuments(actor, id);
    revalidatePath("/", "layout");
    return res;
  });
}
