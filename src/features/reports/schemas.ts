import { z } from "zod";
import { dateKeySchema } from "@/features/targets/schemas";

export const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

export const REPORT_TYPES = ["calls", "employees", "funnel", "banks", "schemes"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** Inclusive IST date range + optional single employee. */
export const ReportQuerySchema = z
  .object({
    from: dateKeySchema,
    to: dateKeySchema,
    staffId: z.string().min(1).max(64).optional(),
  })
  .refine((q) => q.from <= q.to, { message: "The start date must be on or before the end date.", path: ["from"] })
  .refine((q) => (Date.parse(q.to) - Date.parse(q.from)) / DAY_MS + 1 <= MAX_RANGE_DAYS, {
    message: `Pick a range of at most ${MAX_RANGE_DAYS} days.`,
    path: ["to"],
  });

export type ReportQuery = z.infer<typeof ReportQuerySchema>;

export const ExportQuerySchema = z.object({ type: z.enum(REPORT_TYPES) });
