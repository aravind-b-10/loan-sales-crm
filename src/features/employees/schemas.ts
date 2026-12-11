import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "At least 8 characters")
  .max(72, "At most 72 characters")
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit Indian mobile number");

export const EmployeeCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z.union([phoneSchema, z.literal("").transform(() => undefined)]).optional(),
  role: z.enum(["ADMIN", "STAFF"]),
  defaultDailyTarget: z.coerce.number().int().min(1, "Min 1").max(500, "Max 500"),
  password: passwordSchema,
});

export const EmployeeUpdateSchema = EmployeeCreateSchema.omit({ password: true }).extend({ id: z.string().min(1) });

export const ResetPasswordSchema = z.object({ id: z.string().min(1), password: passwordSchema });

export type EmployeeCreateInput = z.input<typeof EmployeeCreateSchema>;
export type EmployeeUpdateInput = z.input<typeof EmployeeUpdateSchema>;
