import { z } from "zod";

export const TARGET_MIN = 1;
export const TARGET_MAX = 500;

export const targetValueSchema = z.coerce
  .number({ error: "Enter a number" })
  .int("Whole numbers only")
  .min(TARGET_MIN, `Min ${TARGET_MIN}`)
  .max(TARGET_MAX, `Max ${TARGET_MAX}`);

/** "YYYY-MM-DD" that is a real calendar date. */
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00.000Z`)) && new Date(`${v}T00:00:00.000Z`).toISOString().startsWith(v), "Invalid date");

export const SetDefaultTargetSchema = z.object({ userId: z.string().min(1), target: targetValueSchema });
export const SetDateTargetSchema = z.object({ userId: z.string().min(1), date: dateKeySchema, target: targetValueSchema });
export const ClearDateTargetSchema = z.object({ userId: z.string().min(1), date: dateKeySchema });
export const BulkDefaultSchema = z.object({ target: targetValueSchema });
