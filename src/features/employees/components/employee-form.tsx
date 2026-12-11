"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { useAction } from "@/hooks/use-action";
import { createEmployeeAction, resetPasswordAction, updateEmployeeAction } from "../actions";

export type EmployeeRow = {
  id: string; name: string; email: string; phone: string | null; role: "ADMIN" | "STAFF";
  isActive: boolean; defaultDailyTarget: number;
};

export function EmployeeForm({ employee, onDone, compact = false }: { employee?: EmployeeRow; onDone: () => void; compact?: boolean }) {
  const cols = compact ? "grid gap-4" : "grid gap-4 sm:grid-cols-2";
  const { run, pending } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const base = { name: f.name, email: f.email, phone: f.phone, role: f.role as "ADMIN" | "STAFF", defaultDailyTarget: f.defaultDailyTarget };
        const res = employee
          ? await run(() => updateEmployeeAction({ ...base, id: employee.id }), { onSuccess: onDone })
          : await run(() => createEmployeeAction({ ...base, password: f.password }), { onSuccess: onDone });
        setErrors(!res.ok ? res.fieldErrors ?? {} : {});
      }}
    >
      <Field label="Full name" htmlFor="emp-name" error={errors.name} required>
        <Input id="emp-name" name="name" defaultValue={employee?.name} required placeholder="Priya Sharma" />
      </Field>
      <div className={cols}>
        <Field label="Email" htmlFor="emp-email" error={errors.email} required>
          <Input id="emp-email" name="email" type="email" defaultValue={employee?.email} required />
        </Field>
        <Field label="Mobile" htmlFor="emp-phone" error={errors.phone}>
          <Input id="emp-phone" name="phone" inputMode="tel" defaultValue={employee?.phone ?? ""} placeholder="98765 43210" />
        </Field>
      </div>
      <div className={cols}>
        <Field label="Role" htmlFor="emp-role">
          <NativeSelect id="emp-role" name="role" defaultValue={employee?.role ?? "STAFF"}>
            <option value="STAFF">Staff (sales executive)</option>
            <option value="ADMIN">Admin</option>
          </NativeSelect>
        </Field>
        <Field label="Daily call target" htmlFor="emp-target" error={errors.defaultDailyTarget}>
          <Input id="emp-target" name="defaultDailyTarget" type="number" min={1} max={500} defaultValue={employee?.defaultDailyTarget ?? 100} />
        </Field>
      </div>
      {!employee && (
        <Field label="Temporary password" htmlFor="emp-pass" error={errors.password} hint="8+ characters with a letter and a number" required>
          <Input id="emp-pass" name="password" type="text" autoComplete="new-password" required />
        </Field>
      )}
      <Button type="submit" disabled={pending} className="mt-1">
        {pending && <Loader2 className="animate-spin" />}
        {employee ? "Save changes" : "Create employee"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ employee, onDone }: { employee: { id: string; name: string }; onDone: () => void }) {
  const { run, pending } = useAction();
  const [error, setError] = useState<string>();
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const pw = String(new FormData(e.currentTarget).get("password") ?? "");
        const res = await run(() => resetPasswordAction(employee.id, pw), { onSuccess: onDone, refresh: false });
        setError(res.ok ? undefined : res.error);
      }}
    >
      <p className="text-sm text-muted-foreground">
        {employee.name} will be signed out of every device and must use the new password.
      </p>
      <Field label="New password" htmlFor="reset-pass" error={error} hint="8+ characters with a letter and a number">
        <Input id="reset-pass" name="password" type="text" autoComplete="new-password" required />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}Reset password
      </Button>
    </form>
  );
}
