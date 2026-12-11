"use client";

import { useState } from "react";
import { Check, Landmark, Loader2, Mail, Pencil, Phone, Plus, Power, Trash2, UserRound } from "lucide-react";
import type { listBanksWithSchemes } from "@/server/services/banks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { Fab, MEmpty } from "@/components/mobile/mobile-page";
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
} from "@/features/banks/actions";

type BankRow = Awaited<ReturnType<typeof listBanksWithSchemes>>[number];
type SchemeRow = BankRow["schemes"][number];

type Sheet =
  | { kind: "bankMenu"; bank: BankRow }
  | { kind: "bankForm"; bank?: BankRow }
  | { kind: "bankOff"; bank: BankRow }
  | { kind: "bankDelete"; bank: BankRow }
  | { kind: "schemeMenu"; scheme: SchemeRow; bank: BankRow }
  | { kind: "schemeForm"; scheme?: SchemeRow; defaultBankId?: string }
  | { kind: "schemeOff"; scheme: SchemeRow }
  | { kind: "schemeDelete"; scheme: SchemeRow };

const MENU_BTN = "flex h-13 w-full items-center gap-3 rounded-xl border px-4 text-left font-medium disabled:opacity-50";
const DEFAULT_DOCS = ["PAN_CARD", "AADHAAR_CARD", "BANK_STATEMENT"];

const bankDeletable = (b: BankRow) => b._count.applications === 0 && b.schemes.every((s) => s._count.applications === 0);

export function BanksMobile({ banks }: { banks: BankRow[] }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const { run, pending } = useAction();
  const close = () => setSheet(null);
  const onClose = (o: boolean) => { if (!o) close(); };
  const anyActive = banks.some((b) => b.isActive);

  return (
    <>
      {banks.length === 0 ? (
        <MEmpty icon={Landmark} title="No banks yet" description="Add a partner bank, then add the loan schemes it offers." />
      ) : (
        <>
          <Button variant="outline" className="mb-4 h-11 w-full rounded-xl" disabled={!anyActive} onClick={() => setSheet({ kind: "schemeForm" })}><Plus />Add scheme</Button>
          <div className="grid gap-4">
            {banks.map((b) => {
              const activeSchemes = b.schemes.filter((s) => s.isActive).length;
              return (
                <section key={b.id} className={cn("overflow-hidden rounded-2xl border bg-card shadow-xs", !b.isActive && "opacity-80")}>
                  <button type="button" onClick={() => setSheet({ kind: "bankMenu", bank: b })} className="flex w-full items-start gap-3 p-3.5 text-left active:bg-muted/50">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-xs font-bold tracking-wide text-primary">{b.code}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold">{b.name}</p>
                        {b.isActive ? <Pill tone="success">Active</Pill> : <Pill>Inactive</Pill>}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {[b.contactName, b.contactPhone, b.contactEmail].filter(Boolean).join(" · ") || "No contact details"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {activeSchemes} active of {b.schemes.length} scheme{b.schemes.length === 1 ? "" : "s"} · {formatNumber(b._count.applications)} application{b._count.applications === 1 ? "" : "s"}
                      </p>
                    </div>
                  </button>
                  {b.schemes.length === 0 ? (
                    <p className="border-t px-3.5 py-3 text-sm text-muted-foreground">No schemes yet — add the loan products this bank offers.</p>
                  ) : (
                    <ul className="divide-y border-t">
                      {b.schemes.map((s) => (
                        <li key={s.id}>
                          <button type="button" onClick={() => setSheet({ kind: "schemeMenu", scheme: s, bank: b })} className={cn("w-full px-3.5 py-3 text-left active:bg-muted/50", !s.isActive && "bg-muted/30")}>
                            <div className="flex items-center justify-between gap-2">
                              <p className="min-w-0 truncate text-sm font-medium">{s.name}</p>
                              <span className="flex shrink-0 items-center gap-1">
                                <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[s.loanType]}</Pill>
                                {!s.isActive && <Pill>Off</Pill>}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                              {s.interestRateMin}–{s.interestRateMax}% · {formatINRCompact(s.minAmount)}–{formatINRCompact(s.maxAmount)} · {s.minTenureMonths}–{s.maxTenureMonths} mo
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Fee {s.processingFeePct}% · {formatNumber(s._count.applications)} app{s._count.applications === 1 ? "" : "s"}{s.openApplications ? ` · ${s.openApplications} open` : ""}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}

      <Fab onClick={() => setSheet({ kind: "bankForm" })} label="Add bank"><Plus className="size-5" />Bank</Fab>

      {/* Bank actions */}
      <BottomSheet
        open={sheet?.kind === "bankMenu"}
        onOpenChange={onClose}
        title={sheet?.kind === "bankMenu" ? sheet.bank.name : ""}
        description={sheet?.kind === "bankMenu" ? <BankContacts bank={sheet.bank} /> : undefined}
      >
        {sheet?.kind === "bankMenu" && (
          <div className="grid gap-2">
            <button type="button" className={MENU_BTN} onClick={() => setSheet({ kind: "bankForm", bank: sheet.bank })}><Pencil className="size-4 text-primary" />Edit bank details</button>
            <button type="button" className={MENU_BTN} disabled={!sheet.bank.isActive} onClick={() => setSheet({ kind: "schemeForm", defaultBankId: sheet.bank.id })}><Plus className="size-4 text-primary" />Add scheme to this bank</button>
            {sheet.bank.isActive ? (
              <button type="button" className={cn(MENU_BTN, "border-destructive/30 text-destructive")} onClick={() => setSheet({ kind: "bankOff", bank: sheet.bank })}><Power className="size-4" />Deactivate bank</button>
            ) : (
              <button
                type="button"
                className={MENU_BTN}
                disabled={pending}
                onClick={() => run(() => setBankActiveAction(sheet.bank.id, true), { onSuccess: close })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4 text-primary" />}Activate bank
              </button>
            )}
            {bankDeletable(sheet.bank) && (
              <button type="button" className={cn(MENU_BTN, "border-destructive/30 text-destructive")} onClick={() => setSheet({ kind: "bankDelete", bank: sheet.bank })}><Trash2 className="size-4" />Delete bank</button>
            )}
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={sheet?.kind === "bankForm"}
        onOpenChange={onClose}
        title={sheet?.kind === "bankForm" && sheet.bank ? `Edit ${sheet.bank.name}` : "Add a bank"}
        description="Partner bank details shown to staff when they pick a scheme."
      >
        {sheet?.kind === "bankForm" && <BankFormMobile bank={sheet.bank} onDone={close} />}
      </BottomSheet>

      <ConfirmSheet
        open={sheet?.kind === "bankOff"}
        onOpenChange={onClose}
        title={sheet?.kind === "bankOff" ? `Deactivate ${sheet.bank.name}?` : ""}
        description="Its schemes can no longer be picked for new applications. Existing applications are not affected."
        confirmLabel="Deactivate bank"
        onConfirm={async () => {
          if (sheet?.kind !== "bankOff") return;
          const res = await run(() => setBankActiveAction(sheet.bank.id, false));
          if (!res.ok) throw new Error(res.error);
        }}
      />

      <ConfirmSheet
        open={sheet?.kind === "bankDelete"}
        onOpenChange={onClose}
        title={sheet?.kind === "bankDelete" ? `Delete ${sheet.bank.name}?` : ""}
        description={sheet?.kind === "bankDelete"
          ? `This bank has no applications. ${sheet.bank.schemes.length ? `Its ${sheet.bank.schemes.length} scheme${sheet.bank.schemes.length === 1 ? "" : "s"} will be deleted too. ` : ""}This cannot be undone — deactivating keeps the history instead.`
          : undefined}
        confirmLabel="Delete bank"
        onConfirm={async () => {
          if (sheet?.kind !== "bankDelete") return;
          const res = await run(() => deleteBankAction(sheet.bank.id));
          if (!res.ok) throw new Error(res.error);
        }}
      />

      {/* Scheme actions */}
      <BottomSheet
        open={sheet?.kind === "schemeMenu"}
        onOpenChange={onClose}
        title={sheet?.kind === "schemeMenu" ? sheet.scheme.name : ""}
        description={sheet?.kind === "schemeMenu" ? `${sheet.bank.name} · ${LOAN_TYPE_LABEL[sheet.scheme.loanType]}` : undefined}
      >
        {sheet?.kind === "schemeMenu" && (
          <div className="grid gap-2">
            <SchemeFacts scheme={sheet.scheme} />
            <button type="button" className={MENU_BTN} onClick={() => setSheet({ kind: "schemeForm", scheme: sheet.scheme })}><Pencil className="size-4 text-primary" />Edit scheme</button>
            {sheet.scheme.isActive ? (
              <button type="button" className={cn(MENU_BTN, "border-destructive/30 text-destructive")} onClick={() => setSheet({ kind: "schemeOff", scheme: sheet.scheme })}><Power className="size-4" />Deactivate scheme</button>
            ) : (
              <button
                type="button"
                className={MENU_BTN}
                disabled={pending || !sheet.bank.isActive}
                onClick={() => run(() => setSchemeActiveAction(sheet.scheme.id, true), { onSuccess: close })}
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Power className="size-4 text-primary" />}
                {sheet.bank.isActive ? "Activate scheme" : "Activate the bank first"}
              </button>
            )}
            {sheet.scheme._count.applications === 0 && (
              <button type="button" className={cn(MENU_BTN, "border-destructive/30 text-destructive")} onClick={() => setSheet({ kind: "schemeDelete", scheme: sheet.scheme })}><Trash2 className="size-4" />Delete scheme</button>
            )}
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={sheet?.kind === "schemeForm"}
        onOpenChange={onClose}
        title={sheet?.kind === "schemeForm" && sheet.scheme ? `Edit ${sheet.scheme.name}` : "Add a loan scheme"}
        description="Ranges are enforced when staff create applications and when approvals are recorded."
      >
        {sheet?.kind === "schemeForm" && <SchemeFormMobile banks={banks} scheme={sheet.scheme} defaultBankId={sheet.defaultBankId} onDone={close} />}
      </BottomSheet>

      <ConfirmSheet
        open={sheet?.kind === "schemeOff"}
        onOpenChange={onClose}
        title={sheet?.kind === "schemeOff" ? `Deactivate ${sheet.scheme.name}?` : ""}
        description="It can no longer be picked for new applications. Existing applications are not affected."
        confirmLabel="Deactivate scheme"
        onConfirm={async () => {
          if (sheet?.kind !== "schemeOff") return;
          const res = await run(() => setSchemeActiveAction(sheet.scheme.id, false));
          if (!res.ok) throw new Error(res.error);
        }}
      />

      <ConfirmSheet
        open={sheet?.kind === "schemeDelete"}
        onOpenChange={onClose}
        title={sheet?.kind === "schemeDelete" ? `Delete ${sheet.scheme.name}?` : ""}
        description="This scheme has no applications, so it can be removed permanently. Deactivating it instead keeps it for reference."
        confirmLabel="Delete scheme"
        onConfirm={async () => {
          if (sheet?.kind !== "schemeDelete") return;
          const res = await run(() => deleteSchemeAction(sheet.scheme.id));
          if (!res.ok) throw new Error(res.error);
        }}
      />
    </>
  );
}

function BankContacts({ bank }: { bank: BankRow }) {
  if (!bank.contactName && !bank.contactPhone && !bank.contactEmail) return <span>No contact details</span>;
  return (
    <span className="mt-1 grid gap-1">
      {bank.contactName && <span className="inline-flex items-center gap-1.5"><UserRound className="size-3.5" />{bank.contactName}</span>}
      {bank.contactPhone && <a href={`tel:+91${bank.contactPhone}`} className="inline-flex items-center gap-1.5 text-primary"><Phone className="size-3.5" />{bank.contactPhone}</a>}
      {bank.contactEmail && <a href={`mailto:${bank.contactEmail}`} className="inline-flex items-center gap-1.5 text-primary"><Mail className="size-3.5" />{bank.contactEmail}</a>}
    </span>
  );
}

function SchemeFacts({ scheme: s }: { scheme: SchemeRow }) {
  return (
    <div className="mb-2">
      <dl className="grid grid-cols-2 gap-2">
        {[
          ["Interest", `${s.interestRateMin}% – ${s.interestRateMax}%`],
          ["Amount", `${formatINRCompact(s.minAmount)} – ${formatINRCompact(s.maxAmount)}`],
          ["Tenure", `${s.minTenureMonths} – ${s.maxTenureMonths} mo`],
          ["Processing fee", `${s.processingFeePct}%`],
          ["Applications", `${formatNumber(s._count.applications)}${s.openApplications ? ` · ${s.openApplications} open` : ""}`],
          ["Status", s.isActive ? "Active" : "Inactive"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted/50 p-2.5">
            <dt className="text-[0.7rem] text-muted-foreground">{k}</dt>
            <dd className="truncate text-sm font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {s.requiredDocuments.map((d) => <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>)}
      </div>
    </div>
  );
}

// ── Forms ────────────────────────────────────────────────────────────────────

function BankFormMobile({ bank, onDone }: { bank?: BankRow; onDone: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useAction();
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const input = { name: f.name, code: f.code, contactName: f.contactName, contactEmail: f.contactEmail, contactPhone: f.contactPhone };
        const res = bank
          ? await run(() => updateBankAction({ ...input, id: bank.id }), { onSuccess: onDone })
          : await run(() => createBankAction(input), { onSuccess: onDone });
        setErrors(res.ok ? {} : res.fieldErrors ?? {});
      }}
    >
      <Field label="Bank name" htmlFor="m-bank-name" error={errors.name} required>
        <Input id="m-bank-name" name="name" defaultValue={bank?.name} required maxLength={80} className="h-11" />
      </Field>
      <Field label="Code" htmlFor="m-bank-code" error={errors.code} required hint="2–10 letters or digits">
        <Input id="m-bank-code" name="code" defaultValue={bank?.code} required maxLength={10} className="h-11 uppercase" placeholder="HDFC" autoCapitalize="characters" />
      </Field>
      <Field label="Contact person" htmlFor="m-bank-contact" error={errors.contactName}>
        <Input id="m-bank-contact" name="contactName" defaultValue={bank?.contactName ?? ""} maxLength={80} className="h-11" />
      </Field>
      <Field label="Contact phone" htmlFor="m-bank-phone" error={errors.contactPhone}>
        <Input id="m-bank-phone" name="contactPhone" type="tel" inputMode="tel" defaultValue={bank?.contactPhone ?? ""} className="h-11" />
      </Field>
      <Field label="Contact email" htmlFor="m-bank-email" error={errors.contactEmail}>
        <Input id="m-bank-email" name="contactEmail" type="email" inputMode="email" defaultValue={bank?.contactEmail ?? ""} className="h-11" />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{bank ? "Save changes" : "Add bank"}</Button>
    </form>
  );
}

function SchemeFormMobile({ banks, scheme, defaultBankId, onDone }: { banks: BankRow[]; scheme?: SchemeRow; defaultBankId?: string; onDone: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<string[]>(scheme?.requiredDocuments ?? DEFAULT_DOCS);
  const [active, setActive] = useState(scheme?.isActive ?? true);
  const { run, pending } = useAction();
  const bankOptions = banks.filter((b) => b.isActive || b.id === scheme?.bankId);
  const toggleDoc = (d: string) => setDocs((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const selectCls = "[&_select]:h-11";

  return (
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
          ? await run(() => updateSchemeAction({ ...input, id: scheme.id }), { onSuccess: onDone })
          : await run(() => createSchemeAction(input), { onSuccess: onDone });
        setErrors(res.ok ? {} : res.fieldErrors ?? {});
      }}
    >
      <Field label="Bank" htmlFor="m-sch-bank" error={errors.bankId} required>
        <NativeSelect id="m-sch-bank" name="bankId" defaultValue={scheme?.bankId ?? defaultBankId ?? ""} required className={selectCls}>
          <option value="" disabled>Choose a bank…</option>
          {bankOptions.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Loan type" htmlFor="m-sch-type" error={errors.loanType} required>
        <NativeSelect id="m-sch-type" name="loanType" defaultValue={scheme?.loanType ?? ""} required className={selectCls}>
          <option value="" disabled>Choose…</option>
          {Object.entries(LOAN_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
      </Field>
      <Field label="Scheme name" htmlFor="m-sch-name" error={errors.name} required>
        <Input id="m-sch-name" name="name" defaultValue={scheme?.name} required maxLength={80} placeholder="e.g. Salary Plus Personal Loan" className="h-11" />
      </Field>
      <RangeFields label="Interest rate (% p.a.)" step="0.01" inputMode="decimal" names={["interestRateMin", "interestRateMax"]} errors={errors} defaults={[scheme?.interestRateMin, scheme?.interestRateMax]} placeholders={["10.5", "16"]} />
      <RangeFields label="Loan amount (₹)" step="1" inputMode="numeric" names={["minAmount", "maxAmount"]} errors={errors} defaults={[scheme?.minAmount, scheme?.maxAmount]} placeholders={["50000", "2500000"]} />
      <RangeFields label="Tenure (months)" step="1" inputMode="numeric" names={["minTenureMonths", "maxTenureMonths"]} errors={errors} defaults={[scheme?.minTenureMonths, scheme?.maxTenureMonths]} placeholders={["12", "60"]} />
      <Field label="Processing fee (%)" htmlFor="m-sch-fee" error={errors.processingFeePct}>
        <Input id="m-sch-fee" name="processingFeePct" type="number" inputMode="decimal" step="0.01" min="0" max="10" defaultValue={scheme?.processingFeePct ?? 0} className="h-11" />
      </Field>
      <Field label="Required documents" error={errors.requiredDocuments} required hint="Staff must get every one of these verified before submitting to the bank.">
        <div className="flex flex-wrap gap-2">
          {Object.entries(DOC_TYPE_LABEL).map(([v, l]) => {
            const on = docs.includes(v);
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDoc(v)}
                className={cn(
                  "inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors",
                  on ? "border-primary/40 bg-primary/12 text-primary" : "text-muted-foreground",
                )}
              >
                {on && <Check className="size-3" />}{l}
              </button>
            );
          })}
        </div>
      </Field>
      <label className="flex h-11 items-center gap-3 rounded-xl border px-4 text-sm">
        <Switch checked={active} onCheckedChange={setActive} />
        Available for new applications
      </label>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}{scheme ? "Save changes" : "Add scheme"}</Button>
    </form>
  );
}

function RangeFields({ label, names, defaults, placeholders, step, inputMode, errors }: {
  label: string;
  names: [string, string];
  defaults: [number | undefined, number | undefined];
  placeholders: [string, string];
  step: string;
  inputMode: "decimal" | "numeric";
  errors: Record<string, string>;
}) {
  const err = errors[names[0]] ?? errors[names[1]];
  return (
    <Field label={label} error={err} required>
      <div className="flex items-center gap-2">
        <Input name={names[0]} type="number" inputMode={inputMode} step={step} min="0" defaultValue={defaults[0]} placeholder={`Min ${placeholders[0]}`} required aria-label={`${label} minimum`} aria-invalid={!!errors[names[0]]} className="h-11" />
        <span className="text-muted-foreground">–</span>
        <Input name={names[1]} type="number" inputMode={inputMode} step={step} min="0" defaultValue={defaults[1]} placeholder={`Max ${placeholders[1]}`} required aria-label={`${label} maximum`} aria-invalid={!!errors[names[1]]} className="h-11" />
      </div>
    </Field>
  );
}
