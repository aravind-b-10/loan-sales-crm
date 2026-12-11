"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { useAction } from "@/hooks/use-action";
import { EMPLOYMENT_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { createLeadAction, updateLeadAction } from "../actions";

export type LeadFormValues = {
  id: string; name: string; phone: string; altPhone: string | null; email: string | null; city: string | null;
  monthlyIncome: number | null; employmentType: string | null; loanType: string | null; loanAmount: number | null;
  source: string; notes: string | null;
};

export function LeadForm({ lead, staff, onDone, isAdmin = true, compact = false }: {
  lead?: LeadFormValues;
  staff?: { id: string; name: string }[];
  onDone: (id?: string) => void;
  isAdmin?: boolean;
  compact?: boolean;
}) {
  const { run, pending } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const grid = compact ? "grid gap-4" : "grid gap-4 sm:grid-cols-2";
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const input = {
          name: f.name, phone: f.phone, altPhone: f.altPhone, email: f.email, city: f.city, monthlyIncome: f.monthlyIncome,
          employmentType: f.employmentType, loanType: f.loanType, loanAmount: f.loanAmount, source: f.source, notes: f.notes,
        };
        const res = lead
          ? await run(() => updateLeadAction({ ...input, id: lead.id }), { onSuccess: () => onDone(lead.id) })
          : await run(() => createLeadAction({ ...input, assignedToId: f.assignedToId || null }), { onSuccess: (d) => onDone(d.id) });
        setErrors(!res.ok ? res.fieldErrors ?? {} : {});
      }}
    >
      <div className={grid}>
        <Field label="Customer name" htmlFor="lead-name" error={errors.name} required>
          <Input id="lead-name" name="name" defaultValue={lead?.name} required />
        </Field>
        <Field label="Mobile" htmlFor="lead-phone" error={errors.phone} required>
          <Input id="lead-phone" name="phone" inputMode="tel" defaultValue={lead?.phone} required placeholder="98765 43210" />
        </Field>
        <Field label="Alternate mobile" htmlFor="lead-alt" error={errors.altPhone}>
          <Input id="lead-alt" name="altPhone" inputMode="tel" defaultValue={lead?.altPhone ?? ""} />
        </Field>
        <Field label="Email" htmlFor="lead-email" error={errors.email}>
          <Input id="lead-email" name="email" type="email" defaultValue={lead?.email ?? ""} />
        </Field>
        <Field label="City" htmlFor="lead-city" error={errors.city}>
          <Input id="lead-city" name="city" defaultValue={lead?.city ?? ""} />
        </Field>
        <Field label="Monthly income (₹)" htmlFor="lead-income" error={errors.monthlyIncome}>
          <Input id="lead-income" name="monthlyIncome" inputMode="numeric" defaultValue={lead?.monthlyIncome ?? ""} />
        </Field>
        <Field label="Employment" htmlFor="lead-emp" error={errors.employmentType}>
          <NativeSelect id="lead-emp" name="employmentType" defaultValue={lead?.employmentType ?? ""}>
            <option value="">Not known</option>
            {Object.entries(EMPLOYMENT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Loan type" htmlFor="lead-loan" error={errors.loanType}>
          <NativeSelect id="lead-loan" name="loanType" defaultValue={lead?.loanType ?? ""}>
            <option value="">Not known</option>
            {Object.entries(LOAN_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Loan amount (₹)" htmlFor="lead-amt" error={errors.loanAmount}>
          <Input id="lead-amt" name="loanAmount" inputMode="numeric" defaultValue={lead?.loanAmount ?? ""} />
        </Field>
        {isAdmin && (
          <Field label="Source" htmlFor="lead-src" error={errors.source}>
            <Input id="lead-src" name="source" defaultValue={lead?.source ?? "MANUAL"} />
          </Field>
        )}
        {!lead && staff && (
          <Field label="Assign to" htmlFor="lead-assign" hint="Leave empty to keep in the unassigned pool">
            <NativeSelect id="lead-assign" name="assignedToId" defaultValue="">
              <option value="">Unassigned</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          </Field>
        )}
      </div>
      <Field label="Notes" htmlFor="lead-notes" error={errors.notes}>
        <Textarea id="lead-notes" name="notes" rows={3} defaultValue={lead?.notes ?? ""} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {lead ? "Save changes" : "Add lead"}
      </Button>
    </form>
  );
}
