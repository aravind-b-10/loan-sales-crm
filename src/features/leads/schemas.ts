import { z } from "zod";
import { phoneSchema } from "@/features/employees/schemas";

const LOAN_TYPES = ["PERSONAL", "HOME", "BUSINESS", "VEHICLE", "LAP", "GOLD", "EDUCATION"] as const;
const EMPLOYMENT = ["SALARIED", "SELF_EMPLOYED", "BUSINESS_OWNER", "PROFESSIONAL", "OTHER"] as const;

const optionalText = (max: number) =>
  z.union([z.string().trim().max(max), z.null(), z.undefined()]).transform((v) => (v ? v : undefined));

const optionalAmount = (max: number, label: string) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === null || v === undefined || v === "" ? undefined : typeof v === "number" ? v : Number(String(v).replace(/[₹,\s]/g, ""))))
    .refine((v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= max), `${label} must be a number between 0 and ${max.toLocaleString("en-IN")}`)
    .transform((v) => (v === undefined ? undefined : Math.round(v)));

/** Accepts enum values case-insensitively, also with spaces / dashes ("self employed"). */
function looseEnum<T extends readonly [string, ...string[]]>(values: T, label: string, aliases: Record<string, T[number]> = {}) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => (v ? v.trim() : ""))
    .transform((v) => {
      if (!v) return undefined;
      const norm = v.toUpperCase().replace(/[\s-]+/g, "_");
      return (aliases[norm] ?? norm) as string;
    })
    .refine((v) => v === undefined || (values as readonly string[]).includes(v), `${label} must be one of: ${values.join(", ").toLowerCase()}`)
    .transform((v) => v as T[number] | undefined);
}

export const LeadInputSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(2, "Name is required").max(100),
  phone: z.string({ error: "Phone is required" }).pipe(phoneSchema),
  altPhone: z.union([z.literal(""), z.null(), z.undefined()]).transform(() => undefined).or(phoneSchema),
  email: z.union([z.literal(""), z.null(), z.undefined()]).transform(() => undefined).or(z.string().trim().toLowerCase().email("Invalid email")),
  city: optionalText(60),
  monthlyIncome: optionalAmount(10_000_000, "Monthly income"),
  employmentType: looseEnum(EMPLOYMENT, "Employment type", { SELFEMPLOYED: "SELF_EMPLOYED", BUSINESS: "BUSINESS_OWNER" }),
  loanType: looseEnum(LOAN_TYPES, "Loan type", { HOME_LOAN: "HOME", PERSONAL_LOAN: "PERSONAL", CAR: "VEHICLE", AUTO: "VEHICLE", LOAN_AGAINST_PROPERTY: "LAP" }),
  loanAmount: optionalAmount(500_000_000, "Loan amount"),
  source: optionalText(40),
  notes: optionalText(1000),
});
export type LeadInput = z.input<typeof LeadInputSchema>;
export type LeadParsed = z.output<typeof LeadInputSchema>;

export const LeadCreateSchema = LeadInputSchema.extend({ assignedToId: z.string().optional().nullable() });
export const LeadUpdateSchema = LeadInputSchema.extend({ id: z.string().min(1) });

/** Column headers accepted in CSV / XLSX uploads (case- and punctuation-insensitive). */
export const IMPORT_COLUMNS: Array<{ key: keyof LeadInput; label: string; aliases: string[]; required?: boolean }> = [
  { key: "name", label: "Name", aliases: ["name", "full name", "customer name", "customer"], required: true },
  { key: "phone", label: "Phone", aliases: ["phone", "mobile", "mobile number", "phone number", "contact", "contact number"], required: true },
  { key: "altPhone", label: "Alternate phone", aliases: ["alternate phone", "alt phone", "alternate mobile", "phone 2"] },
  { key: "email", label: "Email", aliases: ["email", "email address", "e-mail"] },
  { key: "city", label: "City", aliases: ["city", "location", "town"] },
  { key: "monthlyIncome", label: "Monthly income", aliases: ["monthly income", "income", "salary", "net salary"] },
  { key: "employmentType", label: "Employment type", aliases: ["employment type", "employment", "occupation"] },
  { key: "loanType", label: "Loan type", aliases: ["loan type", "product", "loan product"] },
  { key: "loanAmount", label: "Loan amount", aliases: ["loan amount", "amount", "required amount", "loan required"] },
  { key: "source", label: "Source", aliases: ["source", "lead source", "campaign"] },
  { key: "notes", label: "Notes", aliases: ["notes", "remarks", "comments"] },
];

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Maps raw header cells to lead fields. Returns column index per field and unknown headers. */
export function mapImportHeaders(headers: string[]) {
  const map: Partial<Record<keyof LeadInput, number>> = {};
  const unknown: string[] = [];
  headers.forEach((h, i) => {
    const n = norm(String(h ?? ""));
    if (!n) return;
    const col = IMPORT_COLUMNS.find((c) => c.aliases.some((a) => norm(a) === n));
    if (col && map[col.key] === undefined) map[col.key] = i;
    else unknown.push(String(h));
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.required && map[c.key] === undefined).map((c) => c.label);
  return { map, unknown, missing };
}

export function rowToLeadInput(row: unknown[], map: Partial<Record<keyof LeadInput, number>>): LeadInput {
  const out: Record<string, unknown> = {};
  for (const [key, idx] of Object.entries(map)) {
    const v = row[idx as number];
    out[key] = v === null || v === undefined ? undefined : typeof v === "number" ? (key === "phone" || key === "altPhone" ? String(v) : v) : String(v);
  }
  return out as LeadInput;
}

export const MAX_IMPORT_ROWS = 5000;
export const SAMPLE_ROWS = [
  ["Name", "Phone", "Alternate phone", "Email", "City", "Monthly income", "Employment type", "Loan type", "Loan amount", "Source", "Notes"],
  ["Rohit Kulkarni", "9876501234", "", "rohit.k@example.com", "Pune", "85000", "Salaried", "Personal", "500000", "Website", "Wants quick disbursal"],
  ["Fatima Shaikh", "+91 98200 11223", "9820011224", "", "Mumbai", "150000", "Business owner", "Business", "2500000", "Referral", ""],
  ["Karan Mehta", "8800123456", "", "karan.mehta@example.com", "Delhi", "120000", "Salaried", "Home", "4500000", "Facebook", "Looking at 2BHK in Noida"],
];
