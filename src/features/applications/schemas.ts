import { z } from "zod";

const APP_STATUS_VALUES = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "REJECTED", "DISBURSED", "CLOSED"] as const;

const toNumber = (v: unknown) =>
  v === null || v === undefined || v === "" ? undefined : typeof v === "number" ? v : Number(String(v).replace(/[₹,\s%]/g, ""));

const optionalNumber = (label: string) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform(toNumber)
    .refine((v) => v === undefined || Number.isFinite(v), `${label} must be a number`);

const optionalText = (max: number) =>
  z.union([z.string().trim().max(max, `At most ${max} characters`), z.null(), z.undefined()]).transform((v) => (v ? v : undefined));

export const CreateApplicationSchema = z.object({
  leadId: z.string().min(1),
  schemeId: z.string({ error: "Choose a scheme" }).min(1, "Choose a scheme"),
  requestedAmount: z
    .union([z.string(), z.number()])
    .transform(toNumber)
    .pipe(z.number({ error: "Enter the loan amount" }).int("Whole rupees only").positive("Enter the loan amount")),
  tenureMonths: z
    .union([z.string(), z.number()])
    .transform(toNumber)
    .pipe(z.number({ error: "Enter the tenure" }).int("Whole months only").positive("Enter the tenure")),
});
export type CreateApplicationInput = z.input<typeof CreateApplicationSchema>;

export const TransitionSchema = z.object({
  id: z.string().min(1),
  to: z.enum(APP_STATUS_VALUES),
  note: optionalText(1000).optional(),
  reason: optionalText(500).optional(),
  bankReference: optionalText(60).optional(),
  approvedAmount: optionalNumber("Approved amount").transform((v) => (v === undefined ? undefined : Math.round(v))).optional(),
  interestRate: optionalNumber("Interest rate").optional(),
  disbursedAmount: optionalNumber("Disbursed amount").transform((v) => (v === undefined ? undefined : Math.round(v))).optional(),
});
export type TransitionInput = z.input<typeof TransitionSchema>;
