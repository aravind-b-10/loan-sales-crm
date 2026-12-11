"use client";

import { useState } from "react";
import { Building2, Check, Landmark, Loader2, Mail, Pencil, Phone, Plus, Trash2, UserRound } from "lucide-react";
import type { listBanksWithSchemes } from "@/server/services/banks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatINRCompact, formatNumber } from "@/lib/format";
import { DOC_TYPE_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import {
  createBankAction, createSchemeAction, deleteBankAction, deleteSchemeAction, setBankActiveAction, setSchemeActiveAction,
  updateBankAction, updateSchemeAction,
} from "../actions";

type BankRow = Awaited<ReturnType<typeof listBanksWithSchemes>>[number];
type SchemeRow = BankRow["schemes"][number];

export function BanksBoard({ banks }: { banks: BankRow[] }) {
  if (banks.length === 0) {
    return <EmptyState icon={Landmark} title="No banks yet" description="Add a partner bank, then add the loan schemes it offers." action={<AddBankButton />} />;
  }
  return (
    <div className="grid gap-6">
      {banks.map((b) => <BankCard key={b.id} bank={b} banks={banks} />)}
    </div>
  );
}

function BankCard({ bank, banks }: { bank: BankRow; banks: BankRow[] }) {
  const { run, pending } = useAction();
  const totalApps = bank._count.applications;
  const activeSchemes = bank.schemes.filter((s) => s.isActive).length;
  return (
    <section className={cn("overflow-hidden rounded-2xl border bg-card shadow-xs", !bank.isActive && "opacity-80")}>
      <div className="flex flex-col gap-4 border-b p-5 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-sm font-bold tracking-wide text-primary">{bank.code}</div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">{bank.name}</h2>
              {bank.isActive ? <Pill tone="success">Active</Pill> : <Pill>Inactive</Pill>}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {bank.contactName && <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" />{bank.contactName}</span>}
              {bank.contactPhone && <a href={`tel:+91${bank.contactPhone}`} className="inline-flex items-center gap-1.5 hover:text-primary"><Phone className="size-3.5" />{bank.contactPhone}</a>}
              {bank.contactEmail && <a href={`mailto:${bank.contactEmail}`} className="inline-flex items-center gap-1.5 hover:text-primary"><Mail className="size-3.5" />{bank.contactEmail}</a>}
              {!bank.contactName && !bank.contactPhone && !bank.contactEmail && <span>No contact details</span>}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {activeSchemes} active of {bank.schemes.length} scheme{bank.schemes.length === 1 ? "" : "s"} · {formatNumber(totalApps)} application{totalApps === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="mr-1 inline-flex items-center gap-2 text-sm text-muted-foreground">
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            <Switch checked={bank.isActive} disabled={pending} onCheckedChange={(c) => run(() => setBankActiveAction(bank.id, c))} aria-label={bank.isActive ? "Deactivate bank" : "Activate bank"} />
            {bank.isActive ? "Active" : "Inactive"}
          </label>
          <BankFormButton bank={bank} />
          <SchemeFormButton banks={banks} defaultBankId={bank.id} disabled={!bank.isActive} />
          {totalApps === 0 && bank.schemes.every((s) => s._count.applications === 0) && <DeleteBankButton id={bank.id} name={bank.name} schemes={bank.schemes.length} />}
        </div>
      </div>
      {bank.schemes.length === 0 ? (
        <p className="p-5 text-sm text-muted-foreground">No schemes yet — add the loan products this bank offers.</p>
      ) : (
        <ul className="divide-y">
          {bank.schemes.map((s) => <SchemeRowItem key={s.id} scheme={s} banks={banks} bankActive={bank.isActive} />)}
        </ul>
      )}
    </section>
  );
}

function SchemeRowItem({ scheme: s, banks, bankActive }: { scheme: SchemeRow; banks: BankRow[]; bankActive: boolean }) {
  const { run, pending } = useAction();
  return (
    <li className={cn("grid gap-3 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center", !s.isActive && "bg-muted/30")}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{s.name}</p>
          <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[s.loanType]}</Pill>
          {!s.isActive && <Pill>Inactive</Pill>}
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-5">
          <Stat label="Interest" value={`${s.interestRateMin}% – ${s.interestRateMax}%`} />
          <Stat label="Amount" value={`${formatINRCompact(s.minAmount)} – ${formatINRCompact(s.maxAmount)}`} />
          <Stat label="Tenure" value={`${s.minTenureMonths} – ${s.maxTenureMonths} mo`} />
          <Stat label="Processing fee" value={`${s.processingFeePct}%`} />
          <Stat label="Applications" value={`${formatNumber(s._count.applications)}${s.openApplications ? ` · ${s.openApplications} open` : ""}`} />
        </dl>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {s.requiredDocuments.map((d) => (
            <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="mr-1 inline-flex items-center gap-2 text-sm text-muted-foreground">
          {pending && <Loader2 className="size-4 animate-spin" />}
          <Switch
            checked={s.isActive}
            disabled={pending || (!bankActive && !s.isActive)}
            onCheckedChange={(c) => run(() => setSchemeActiveAction(s.id, c))}
            aria-label={s.isActive ? "Deactivate scheme" : "Activate scheme"}
          />
          {s.isActive ? "Active" : "Inactive"}
        </label>
        <SchemeFormButton banks={banks} scheme={s} />
        {s._count.applications === 0 && <DeleteSchemeButton id={s.id} name={s.name} />}
      </div>
    </li>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium tabular-nums">{value}</dd>
    </div>
  );
}

// ── Bank form ────────────────────────────────────────────────

export function AddBankButton() {
  return <BankFormButton />;
}

function BankFormButton({ bank }: { bank?: BankRow }) {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useAction();
  return (
    <>
      {bank ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil />Edit</Button>
      ) : (
        <Button onClick={() => setOpen(true)}><Plus />Add bank</Button>
      )}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setErrors({}); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Building2 className="size-4 text-primary" />{bank ? `Edit ${bank.name}` : "Add a bank"}</DialogTitle>
            <DialogDescription>Partner bank details shown to staff when they pick a scheme.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
              const input = { name: f.name, code: f.code, contactName: f.contactName, contactEmail: f.contactEmail, contactPhone: f.contactPhone };
              const res = bank
                ? await run(() => updateBankAction({ ...input, id: bank.id }), { onSuccess: () => setOpen(false) })
                : await run(() => createBankAction(input), { onSuccess: () => setOpen(false) });
              setErrors(res.ok ? {} : res.fieldErrors ?? {});
            }}
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field label="Bank name" htmlFor="bank-name" error={errors.name} required>
                <Input id="bank-name" name="name" defaultValue={bank?.name} required maxLength={80} />
              </Field>
              <Field label="Code" htmlFor="bank-code" error={errors.code} required>
                <Input id="bank-code" name="code" defaultValue={bank?.code} required maxLength={10} className="uppercase" placeholder="HDFC" />
              </Field>
            </div>
            <Field label="Contact person" htmlFor="bank-contact" error={errors.contactName}>
              <Input id="bank-contact" name="contactName" defaultValue={bank?.contactName ?? ""} maxLength={80} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact phone" htmlFor="bank-phone" error={errors.contactPhone}>
                <Input id="bank-phone" name="contactPhone" inputMode="tel" defaultValue={bank?.contactPhone ?? ""} />
              </Field>
              <Field label="Contact email" htmlFor="bank-email" error={errors.contactEmail}>
                <Input id="bank-email" name="contactEmail" type="email" defaultValue={bank?.contactEmail ?? ""} />
              </Field>
            </div>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{bank ? "Save changes" : "Add bank"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteBankButton({ id, name, schemes }: { id: string; name: string; schemes: number }) {
  const { run } = useAction();
  return (
    <ConfirmButton
      trigger={<Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Delete ${name}`}><Trash2 /></Button>}
      title={`Delete ${name}?`}
      description={`This bank has no applications. ${schemes ? `Its ${schemes} scheme${schemes === 1 ? "" : "s"} will be deleted too. ` : ""}This cannot be undone — deactivating keeps the history instead.`}
      confirmLabel="Delete bank"
      onConfirm={async () => {
        const res = await run(() => deleteBankAction(id));
        if (!res.ok) throw new Error(res.error);
      }}
    />
  );
}

// ── Scheme form ──────────────────────────────────────────────

export function AddSchemeButton({ banks }: { banks: BankRow[] }) {
  return <SchemeFormButton banks={banks} disabled={!banks.some((b) => b.isActive)} />;
}

function SchemeFormButton({ banks, scheme, defaultBankId, disabled }: { banks: BankRow[]; scheme?: SchemeRow; defaultBankId?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<string[]>(scheme?.requiredDocuments ?? ["PAN_CARD", "AADHAAR_CARD", "BANK_STATEMENT"]);
  const [active, setActive] = useState(scheme?.isActive ?? true);
  const { run, pending } = useAction();
  const bankOptions = banks.filter((b) => b.isActive || b.id === scheme?.bankId);
  const toggleDoc = (d: string) => setDocs((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  return (
    <>
      {scheme ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil />Edit</Button>
      ) : (
        <Button variant={defaultBankId ? "outline" : "default"} size={defaultBankId ? "sm" : "default"} disabled={disabled} onClick={() => setOpen(true)}><Plus />Add scheme</Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setErrors({});
            setDocs(scheme?.requiredDocuments ?? ["PAN_CARD", "AADHAAR_CARD", "BANK_STATEMENT"]);
            setActive(scheme?.isActive ?? true);
          }
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{scheme ? `Edit ${scheme.name}` : "Add a loan scheme"}</DialogTitle>
            <DialogDescription>Ranges are enforced when staff create applications and when approvals are recorded.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
              const input = {
                bankId: f.bankId, name: f.name, loanType: f.loanType as "PERSONAL",
                interestRateMin: f.interestRateMin, interestRateMax: f.interestRateMax,
                minAmount: f.minAmount, maxAmount: f.maxAmount,
                minTenureMonths: f.minTenureMonths, maxTenureMonths: f.maxTenureMonths,
                processingFeePct: f.processingFeePct || "0",
                requiredDocuments: docs as ["PAN_CARD"], isActive: active,
              };
              const res = scheme
                ? await run(() => updateSchemeAction({ ...input, id: scheme.id }), { onSuccess: () => setOpen(false) })
                : await run(() => createSchemeAction(input), { onSuccess: () => setOpen(false) });
              setErrors(res.ok ? {} : res.fieldErrors ?? {});
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bank" htmlFor="sch-bank" error={errors.bankId} required>
                <NativeSelect id="sch-bank" name="bankId" defaultValue={scheme?.bankId ?? defaultBankId ?? ""} required>
                  <option value="" disabled>Choose a bank…</option>
                  {bankOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Loan type" htmlFor="sch-type" error={errors.loanType} required>
                <NativeSelect id="sch-type" name="loanType" defaultValue={scheme?.loanType ?? ""} required>
                  <option value="" disabled>Choose…</option>
                  {Object.entries(LOAN_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Scheme name" htmlFor="sch-name" error={errors.name} required>
              <Input id="sch-name" name="name" defaultValue={scheme?.name} required maxLength={80} placeholder="e.g. Salary Plus Personal Loan" />
            </Field>
            <RangeFields
              label="Interest rate (% p.a.)" step="0.01" names={["interestRateMin", "interestRateMax"]} errors={errors}
              defaults={[scheme?.interestRateMin, scheme?.interestRateMax]} placeholders={["10.5", "16"]}
            />
            <RangeFields
              label="Loan amount (₹)" step="1" names={["minAmount", "maxAmount"]} errors={errors}
              defaults={[scheme?.minAmount, scheme?.maxAmount]} placeholders={["50000", "2500000"]}
            />
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
              <RangeFields
                label="Tenure (months)" step="1" names={["minTenureMonths", "maxTenureMonths"]} errors={errors}
                defaults={[scheme?.minTenureMonths, scheme?.maxTenureMonths]} placeholders={["12", "60"]}
              />
              <Field label="Processing fee (%)" htmlFor="sch-fee" error={errors.processingFeePct}>
                <Input id="sch-fee" name="processingFeePct" type="number" step="0.01" min="0" max="10" defaultValue={scheme?.processingFeePct ?? 0} />
              </Field>
            </div>
            <Field label="Required documents" error={errors.requiredDocuments} required hint="Staff must get every one of these verified before submitting to the bank.">
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(DOC_TYPE_LABEL).map(([v, l]) => {
                  const on = docs.includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleDoc(v)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        on ? "border-primary/40 bg-primary/12 text-primary" : "text-muted-foreground hover:bg-muted",
                      )}
                    >
                      {on && <Check className="size-3" />}{l}
                    </button>
                  );
                })}
              </div>
            </Field>
            <label className="flex items-center gap-2.5 text-sm">
              <Switch checked={active} onCheckedChange={setActive} />
              Available for new applications
            </label>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{scheme ? "Save changes" : "Add scheme"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RangeFields({ label, names, defaults, placeholders, step, errors }: {
  label: string;
  names: [string, string];
  defaults: [number | undefined, number | undefined];
  placeholders: [string, string];
  step: string;
  errors: Record<string, string>;
}) {
  const err = errors[names[0]] ?? errors[names[1]];
  return (
    <Field label={label} error={err} required>
      <div className="flex items-center gap-2">
        <Input name={names[0]} type="number" step={step} min="0" defaultValue={defaults[0]} placeholder={`Min ${placeholders[0]}`} required aria-label={`${label} minimum`} aria-invalid={!!errors[names[0]]} />
        <span className="text-muted-foreground">–</span>
        <Input name={names[1]} type="number" step={step} min="0" defaultValue={defaults[1]} placeholder={`Max ${placeholders[1]}`} required aria-label={`${label} maximum`} aria-invalid={!!errors[names[1]]} />
      </div>
    </Field>
  );
}

function DeleteSchemeButton({ id, name }: { id: string; name: string }) {
  const { run } = useAction();
  return (
    <ConfirmButton
      trigger={<Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Delete ${name}`}><Trash2 /></Button>}
      title={`Delete ${name}?`}
      description="This scheme has no applications, so it can be removed permanently. Deactivating it instead keeps it for reference."
      confirmLabel="Delete scheme"
      onConfirm={async () => {
        const res = await run(() => deleteSchemeAction(id));
        if (!res.ok) throw new Error(res.error);
      }}
    />
  );
}
