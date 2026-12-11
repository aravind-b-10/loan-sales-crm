"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { verifyPassword } from "@/server/auth/password";
import { createSession, destroySession } from "@/server/auth/session";

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

// Used to keep response time similar when the email does not exist.
const DUMMY_HASH = "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.9JQm7oR8u3qQ5r9v9iW8bXl0b1rS";

export type LoginState = { error?: string; email?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { email, password, next } = parsed.data;

  const user = await db.user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return { error: "Incorrect email or password.", email };
  if (!user.isActive) return { error: "This account has been deactivated. Contact your admin.", email };

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user);

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  if (user.role === "ADMIN") redirect(safeNext && (safeNext.startsWith("/admin") || safeNext.startsWith("/mobile/admin")) ? safeNext : "/admin");
  redirect(safeNext && safeNext.startsWith("/staff") ? safeNext : "/staff");
}

export async function logoutAction(formData: FormData) {
  await destroySession();
  const to = formData.get("to");
  redirect(to === "mobile" ? "/login?next=/mobile/admin" : "/login");
}
