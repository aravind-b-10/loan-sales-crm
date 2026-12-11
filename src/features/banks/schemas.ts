import { z } from "zod";
import { phoneSchema } from "@/features/employees/schemas";

export const LOAN_TYPE_VALUES = ["PERSONAL", "HOME", "BUSINESS", "VEHICLE", "LAP", "GOLD", "EDUCATION"] as const;
export const DOCUMENT_TYPE_VALUES = [
  "PAN_CARD", "AADHAAR_CARD", "PHOTO", "ADDRESS_PROOF", "BANK_STATEMENT", "SALARY_SLIP", "FORM_16", "ITR",
  "BUSINESS_PROOF", "PROPERTY_PAPERS", "VEHICLE_QUOTATION",
] as const;

const optionalText = (max: number) =>
  z.union([z.string().trim().max(max), z.null(), z.undefined()]).transform((v) => (v ? v : null));

/** Accepts "1,00,000" / "₹ 5L"-free numeric strings and numbers. */
const numberish = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v : Number(String(v).replace(/[₹,\s%]/g, ""))))
    .refine((v) => Number.isFinite(v), `${label} must be a number`);

export const BankSchema = z.object({
  name: z.string({ error: "Bank name is required" }).trim().min(2, "Bank name is required").max(80),
  code: z
    .string({ error: "Code is required" })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Code: 2–10 letters or digits"),
  contactName: optionalText(80).optional(),
  contactEmail: z
    .union([z.literal(""), z.null(), z.undefined()])
    .transform(() => null)
    .or(z.string().trim().toLowerCase().email("Enter a valid email"))
    .optional(),
  contactPhone: z.union([z.literal(""), z.null(), z.undefined()]).transform(() => null).or(phoneSchema).optional(),
});
export const BankUpdateSchema = BankSchema.extend({ id: z.string().min(1) });
export type BankInput = z.input<typeof BankSchema>;

export const SchemeSchema = z
  .object({
    bankId: z.string().min(1, "Choose a bank"),
    name: z.string({ error: "Scheme name is required" }).trim().min(2, "Scheme name is required").max(80),
    loanType: z.enum(LOAN_TYPE_VALUES, { error: "Choose a loan type" }),
    interestRateMin: numberish("Minimum rate").pipe(z.number().min(0.1, "Rate must be at least 0.1%").max(60, "Rate cannot exceed 60%")),
    interestRateMax: numberish("Maximum rate").pipe(z.number().min(0.1, "Rate must be at least 0.1%").max(60, "Rate cannot exceed 60%")),
    minAmount: numberish("Minimum amount").pipe(z.number().int("Whole rupees only").min(1_000, "At least ₹1,000").max(1_000_000_000, "At most ₹100 Cr")),
    maxAmount: numberish("Maximum amount").pipe(z.number().int("Whole rupees only").min(1_000, "At least ₹1,000").max(1_000_000_000, "At most ₹100 Cr")),
    minTenureMonths: numberish("Minimum tenure").pipe(z.number().int("Whole months only").min(1, "At least 1 month").max(480, "At most 480 months")),
    maxTenureMonths: numberish("Maximum tenure").pipe(z.number().int("Whole months only").min(1, "At least 1 month").max(480, "At most 480 months")),
    processingFeePct: numberish("Processing fee").pipe(z.number().min(0, "Cannot be negative").max(10, "At most 10%")),
    requiredDocuments: z.array(z.enum(DOCUMENT_TYPE_VALUES)).min(1, "Pick at least one required document").transform((a) => [...new Set(a)]),
    isActive: z.boolean().optional().default(true),
  })
  .superRefine((s, ctx) => {
    if (s.interestRateMin > s.interestRateMax) ctx.addIssue({ code: "custom", path: ["interestRateMax"], message: "Max rate must be ≥ min rate" });
    if (s.minAmount > s.maxAmount) ctx.addIssue({ code: "custom", path: ["maxAmount"], message: "Max amount must be ≥ min amount" });
    if (s.minTenureMonths > s.maxTenureMonths) ctx.addIssue({ code: "custom", path: ["maxTenureMonths"], message: "Max tenure must be ≥ min tenure" });
  });
export type SchemeInput = z.input<typeof SchemeSchema>;
