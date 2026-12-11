import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "./errors";

import type { ActionResult } from "@/lib/action-types";
export type { ActionResult };

/** Runs a server action body and converts known errors into a typed result for the client. */
export async function runAction<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of err.issues) {
        const k = issue.path.join(".") || "_";
        if (!fieldErrors[k]) fieldErrors[k] = issue.message;
      }
      return { ok: false, error: Object.values(fieldErrors)[0] ?? "Invalid input.", fieldErrors };
    }
    if (err instanceof AppError) return { ok: false, error: err.message };
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "A record with the same unique value already exists." };
    }
    console.error("[action]", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
