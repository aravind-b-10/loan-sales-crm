"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/session";
import { runAction } from "@/server/action";
import * as svc from "@/server/services/documents";

export async function verifyDocumentAction(id: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.verifyDocument(actor, id);
    revalidatePath("/", "layout");
  }, "Document verified");
}

export async function rejectDocumentAction(id: string, reason: string) {
  return runAction(async () => {
    const actor = await requireAdmin();
    await svc.rejectDocument(actor, id, reason);
    revalidatePath("/", "layout");
  }, "Document rejected — staff will be asked to re-upload");
}
