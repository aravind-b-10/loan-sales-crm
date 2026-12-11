"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, Ban, BadgeCheck, Banknote, CheckCircle2, FileText, Hourglass, Landmark, Loader2, Lock, Plus, Send, ThumbsDown, Wallet,
} from "lucide-react";
import type { ApplicationListRow } from "@/server/services/applications";
import type { ActiveScheme } from "@/server/services/banks";
import type { ApplicationStatus } from "@/server/workflow/application";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { MEmpty } from "@/components/mobile/mobile-page";
import { Field } from "@/components/shared/field";
import { AppStatusBadge, Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatINR, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { APP_STATUS_LABEL, DOC_TYPE_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { createApplicationAction, transitionApplicationAction } from "@/features/applications/actions";

const BASE = "/mobile/admin/applications";

// ── List ─────────────────────────────────────────────────────────────────────

export function ApplicationsListMobile({ rows }: { rows: ApplicationListRow[] }) {
  if (rows.length === 0) {
    return <MEmpty icon={Wallet} title="No applications found" description="Adjust the filters, or create an application from an interested lead." />;
  }
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => {
        const amountKind = r.disbursedAmount != null ? "disbursed" : r.approvedAmount != null ? "approved" : "requested";
        return (
          <li key={r.id}>
            <Link href={`${BASE}/${r.id}`} className="block rounded-2xl border bg-card p-3.5 shadow-xs active:scale-[0.99]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.lead.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{r.applicationNo} · {formatPhone(r.lead.phone)}</p>
                </div>
                <AppStatusBadge status={r.status} />
              </div>
              <div className="mt-2.5 flex items-end justify-between gap-2">
                <p className="min-w-0 truncate text-xs text-muted-foreground">{r.bank.name} · {r.scheme.name}<br />{LOAN_TYPE_LABEL[r.scheme.loanType]} · {r.owner.name.split(" ")[0]}</p>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">{formatINRCompact(r.disbursedAmount ?? r.approvedAmount ?? r.requestedAmount)}</p>
                  <p className="text-[0.7rem] text-muted-foreground">{amountKind} · {r.tenureMonths} mo</p>
                </div>
              </div>
              <p className="mt-1.5 text-[0.7rem] text-muted-foreground">Updated {formatRelative(r.updatedAt)}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ── Next step (status transitions) ───────────────────────────────────────────

const META: Record<ApplicationStatus, { label: string; icon: React.ComponentType<{ className?: string }>; description: string; destructive?: boolean }> = {
  DOCUMENTS_PENDING: { label: "Documents pending", icon: Hourglass, description: "" },
  SUBMITTED_TO_BANK: { label: "Submit to bank", icon: Send, description: "All required documents are verified — send the file to the bank." },
  UNDER_REVIEW: { label: "Mark under review", icon: Hourglass, description: "The bank has acknowledged the file and started its review." },
  APPROVED: { label: "Record approval", icon: BadgeCheck, description: "Enter the sanctioned amount and rate from the bank's approval." },
  REJECTED: { label: "Record rejection", icon: ThumbsDown, description: "The bank declined the application.", destructive: true },
  DISBURSED: { label: "Record disbursal", icon: Banknote, description: "The bank has paid out the loan." },
  CLOSED: { label: "Close application", icon: Ban, description: "Close this file. Closed applications cannot be reopened.", destructive: true },
};

const EARLY_CLOSE: ApplicationStatus[] = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "APPROVED"];

type NextStepApp = {
  id: string;
  status: ApplicationStatus;
  allowedTransitions: ApplicationStatus[];
  missingVerified: string[];
  requestedAmount: number;
  approvedAmount: number | null;
  interestRate: number | null;
  bankReference: string | null;
  scheme: { minAmount: number; maxAmount: number; interestRateMin: number; interestRateMax: number };
};

export function NextStepMobile({ app }: { app: NextStepApp }) {
  const [target, setTarget] = useState<ApplicationStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useAction();
  const allowed = app.allowedTransitions;
  const blockedSubmit = allowed.includes("SUBMITTED_TO_BANK") && app.missingVerified.length > 0;
  const m = target ? META[target] : null;
  const reasonRequired = target === "REJECTED" || (target === "CLOSED" && EARLY_CLOSE.includes(app.status));

  if (allowed.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-muted/60 px-3.5 py-3 text-sm text-muted-foreground">
        <Lock className="size-4 shrink-0" />
        {app.status === "CLOSED" ? "This application is closed — no further steps." : "No further steps are available."}
      </p>
    );
  }

  return (
    <div className="grid gap-2">
      {blockedSubmit && (
        <div className="flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-3.5 py-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <span>
            Submit is locked until every required document is verified. Not verified yet:{" "}
            <b className="font-medium">{app.missingVerified.map((t) => DOC_TYPE_LABEL[t] ?? t).join(", ")}</b>.
          </span>
        </div>
      )}
      {allowed.map((to) => {
        const meta = META[to];
        return (
          <Button
            key={to}
            size="lg"
            variant={meta.destructive ? "outline" : "default"}
            className={cn("h-12 w-full rounded-xl", meta.destructive && "text-destructive")}
            disabled={to === "SUBMITTED_TO_BANK" && blockedSubmit}
            onClick={() => { setTarget(to); setErrors({}); setOpen(true); }}
          >
            <meta.icon />{meta.label}
          </Button>
        );
      })}

      <BottomSheet open={open} onOpenChange={(o) => !pending && setOpen(o)} title={m?.label ?? ""} description={m?.description}>
        {target && m && (
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
              const res = await run(
                () => transitionApplicationAction({
                  id: app.id, to: target, note: f.note, reason: f.reason, bankReference: f.bankReference,
                  approvedAmount: f.approvedAmount, interestRate: f.interestRate, disbursedAmount: f.disbursedAmount,
                }),
                { success: `Moved to ${APP_STATUS_LABEL[target]?.toLowerCase()}`, onSuccess: () => setOpen(false) },
              );
              setErrors(res.ok ? {} : res.fieldErrors ?? {});
            }}
          >
            {target === "SUBMITTED_TO_BANK" && (
              <Field label="Bank reference / login ID" htmlFor="tr-ref" error={errors.bankReference} hint="Optional — the bank's file or login number, if issued.">
                <Input id="tr-ref" name="bankReference" maxLength={60} defaultValue={app.bankReference ?? ""} className="h-11" />
              </Field>
            )}
            {target === "APPROVED" && (
              <>
                <Field label="Approved amount (₹)" htmlFor="tr-amt" error={errors.approvedAmount} hint={`Up to ${formatINR(app.scheme.maxAmount)}`} required>
                  <Input id="tr-amt" name="approvedAmount" type="number" inputMode="numeric" min={1} max={app.scheme.maxAmount} defaultValue={app.requestedAmount} required className="h-11" />
                </Field>
                <Field label="Interest rate (% p.a.)" htmlFor="tr-rate" error={errors.interestRate} hint={`${app.scheme.interestRateMin}% – ${app.scheme.interestRateMax}%`} required>
                  <Input id="tr-rate" name="interestRate" type="number" inputMode="decimal" step="0.01" min={app.scheme.interestRateMin} max={app.scheme.interestRateMax} defaultValue={app.scheme.interestRateMin} required className="h-11" />
                </Field>
                <Field label="Sanction reference" htmlFor="tr-ref2" hint="Optional">
                  <Input id="tr-ref2" name="bankReference" maxLength={60} defaultValue={app.bankReference ?? ""} className="h-11" />
                </Field>
              </>
            )}
            {target === "DISBURSED" && (
              <Field label="Disbursed amount (₹)" htmlFor="tr-disb" error={errors.disbursedAmount} hint={app.approvedAmount ? `Approved: ${formatINR(app.approvedAmount)}` : undefined} required>
                <Input id="tr-disb" name="disbursedAmount" type="number" inputMode="numeric" min={1} max={app.approvedAmount ?? undefined} defaultValue={app.approvedAmount ?? ""} required className="h-11" />
              </Field>
            )}
            {(target === "REJECTED" || target === "CLOSED") && (
              <Field
                label={target === "REJECTED" ? "Rejection reason" : "Reason for closing"}
                htmlFor="tr-reason"
                error={errors.reason}
                required={reasonRequired}
                hint={reasonRequired ? undefined : "Optional"}
              >
                <Textarea id="tr-reason" name="reason" rows={3} maxLength={500} required={reasonRequired} placeholder={target === "REJECTED" ? "e.g. CIBIL score below the bank's cut-off" : "e.g. Customer no longer needs the loan"} />
              </Field>
            )}
            <Field label="Note" htmlFor="tr-note" error={errors.note} hint="Optional — saved in the status history.">
              <Textarea id="tr-note" name="note" rows={2} maxLength={1000} />
            </Field>
            <div className="grid gap-2">
              <Button
                type="submit"
                size="lg"
                variant={m.destructive ? "destructive" : "default"}
                className={cn("w-full", m.destructive && "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive")}
                disabled={pending}
              >
                {pending && <Loader2 className="animate-spin" />}{m.label}
              </Button>
              <Button type="button" size="lg" variant="outline" className="w-full" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}

// ── Create application (mobile equivalent of CreateApplicationDialog) ────────

export function CreateApplicationMobile({ lead, schemes }: {
  lead: { id: string; name: string; loanType: string | null; loanAmount: number | null };
  schemes: ActiveScheme[];
}) {
  const [open, setOpen] = useState(false);
  const hasMatching = !!lead.loanType && schemes.some((s) => s.loanType === lead.loanType);
  const [showAll, setShowAll] = useState(!hasMatching);
  const [schemeId, setSchemeId] = useState("");
  const [amount, setAmount] = useState(lead.loanAmount ? String(lead.loanAmount) : "");
  const [tenure, setTenure] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useAction();
  const router = useRouter();

  const visible = showAll || !lead.loanType ? schemes : schemes.filter((s) => s.loanType === lead.loanType);
  const scheme = schemes.find((s) => s.id === schemeId);
  const amt = Number(amount.replace(/[,\s₹]/g, ""));
  const ten = Number(tenure);
  const amountErr = scheme && amount && (!Number.isFinite(amt) || amt < scheme.minAmount || amt > scheme.maxAmount)
    ? `Between ${formatINR(scheme.minAmount)} and ${formatINR(scheme.maxAmount)}` : undefined;
  const tenureErr = scheme && tenure && (!Number.isInteger(ten) || ten < scheme.minTenureMonths || ten > scheme.maxTenureMonths)
    ? `Between ${scheme.minTenureMonths} and ${scheme.maxTenureMonths} months` : undefined;

  const pick = (s: ActiveScheme) => {
    setSchemeId(s.id);
    if (!tenure) setTenure(String(Math.min(s.maxTenureMonths, Math.max(s.minTenureMonths, 36))));
    setErrors({});
  };
  const reset = () => {
    setSchemeId("");
    setAmount(lead.loanAmount ? String(lead.loanAmount) : "");
    setTenure("");
    setErrors({});
    setShowAll(!hasMatching);
  };

  return (
    <>
      <Button size="lg" className="h-12 w-full rounded-xl" onClick={() => setOpen(true)}><Plus />Create application</Button>
      <BottomSheet
        open={open}
        onOpenChange={(o) => { if (pending) return; setOpen(o); if (!o) reset(); }}
        title="New loan application"
        description={`For ${lead.name}${lead.loanType ? ` · wants a ${LOAN_TYPE_LABEL[lead.loanType]?.toLowerCase()} loan` : ""}${lead.loanAmount ? ` of ${formatINRCompact(lead.loanAmount)}` : ""}. The required documents are added to the lead's checklist.`}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-medium">1. Choose a scheme</p>
          {lead.loanType && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={showAll} onCheckedChange={setShowAll} size="sm" />
              All loan types
            </label>
          )}
        </div>
        {visible.length === 0 ? (
          <MEmpty
            icon={Landmark}
            title="No active schemes"
            description={lead.loanType && !showAll ? `No active scheme for ${LOAN_TYPE_LABEL[lead.loanType]} loans — show all types or add one under Banks & schemes.` : "Add or activate a scheme under Banks & schemes."}
          />
        ) : (
          <ul className="grid gap-2" role="radiogroup" aria-label="Scheme">
            {visible.map((s) => {
              const selected = s.id === schemeId;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => pick(s)}
                    className={cn("w-full rounded-xl border p-3 text-left transition-colors", selected && "border-primary bg-primary/8 ring-1 ring-primary/40")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        {selected ? <CheckCircle2 className="size-4 shrink-0 text-primary" /> : <span className="size-4 shrink-0 rounded-full border" />}
                        <span className="truncate">{s.name}</span>
                      </span>
                      <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[s.loanType]}</Pill>
                    </div>
                    <p className="mt-0.5 pl-6 text-xs text-muted-foreground">{s.bank.name}</p>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 pl-6 text-xs">
                      <span><span className="text-muted-foreground">Rate </span><b className="font-medium">{s.interestRateMin}–{s.interestRateMax}%</b></span>
                      <span><span className="text-muted-foreground">Fee </span><b className="font-medium">{s.processingFeePct}%</b></span>
                      <span><span className="text-muted-foreground">Amount </span><b className="font-medium">{formatINRCompact(s.minAmount)}–{formatINRCompact(s.maxAmount)}</b></span>
                      <span><span className="text-muted-foreground">Tenure </span><b className="font-medium">{s.minTenureMonths}–{s.maxTenureMonths} mo</b></span>
                    </div>
                    {selected && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
                        <FileText className="size-3.5 text-muted-foreground" />
                        {s.requiredDocuments.map((d) => <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>)}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className={cn("mt-5 grid gap-3", !scheme && "pointer-events-none opacity-50")} aria-disabled={!scheme}>
          <p className="text-sm font-medium">2. Amount and tenure</p>
          <Field label="Requested amount (₹)" htmlFor="m-app-amount" error={amountErr ?? errors.requestedAmount} hint={scheme ? `${formatINR(scheme.minAmount)} – ${formatINR(scheme.maxAmount)}` : undefined} required>
            <Input id="m-app-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!scheme} placeholder="500000" aria-invalid={!!amountErr} className="h-11" />
          </Field>
          <Field label="Tenure (months)" htmlFor="m-app-tenure" error={tenureErr ?? errors.tenureMonths} hint={scheme ? `${scheme.minTenureMonths} – ${scheme.maxTenureMonths} months` : undefined} required>
            <Input id="m-app-tenure" type="number" inputMode="numeric" min={scheme?.minTenureMonths} max={scheme?.maxTenureMonths} value={tenure} onChange={(e) => setTenure(e.target.value)} disabled={!scheme} aria-invalid={!!tenureErr} className="h-11" />
          </Field>
          {errors.schemeId && <p className="text-xs text-destructive">{errors.schemeId}</p>}
        </div>

        <Button
          size="lg"
          className="mt-5 w-full"
          disabled={pending || !scheme || !amount || !tenure || !!amountErr || !!tenureErr}
          onClick={async () => {
            const res = await run(
              () => createApplicationAction({ leadId: lead.id, schemeId, requestedAmount: amount, tenureMonths: tenure }),
              {
                success: (d) => `Application ${d.applicationNo} created`,
                onSuccess: (d) => { setOpen(false); reset(); router.push(`${BASE}/${d.id}`); },
                refresh: false,
              },
            );
            if (!res.ok) setErrors(res.fieldErrors ?? {});
          }}
        >
          {pending && <Loader2 className="animate-spin" />}Create application
        </Button>
      </BottomSheet>
    </>
  );
}
