"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, Ban, BadgeCheck, Banknote, Hourglass, Loader2, Lock, Send, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { useAction } from "@/hooks/use-action";
import { formatINR } from "@/lib/format";
import { APP_STATUS_LABEL, DOC_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { transitionApplicationAction } from "../actions";

type Status = "DOCUMENTS_PENDING" | "SUBMITTED_TO_BANK" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "DISBURSED" | "CLOSED";

const META: Record<Status, { label: string; icon: React.ComponentType<{ className?: string }>; description: string; destructive?: boolean }> = {
  DOCUMENTS_PENDING: { label: "Documents pending", icon: Hourglass, description: "" },
  SUBMITTED_TO_BANK: { label: "Submit to bank", icon: Send, description: "All required documents are verified — send the file to the bank." },
  UNDER_REVIEW: { label: "Mark under review", icon: Hourglass, description: "The bank has acknowledged the file and started its review." },
  APPROVED: { label: "Record approval", icon: BadgeCheck, description: "Enter the sanctioned amount and rate from the bank's approval." },
  REJECTED: { label: "Record rejection", icon: ThumbsDown, description: "The bank declined the application.", destructive: true },
  DISBURSED: { label: "Record disbursal", icon: Banknote, description: "The bank has paid out the loan." },
  CLOSED: { label: "Close application", icon: Ban, description: "Close this file. Closed applications cannot be reopened.", destructive: true },
};

const EARLY_CLOSE: Status[] = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "APPROVED"];

export function NextStepPanel({ app, isAdmin }: {
  app: {
    id: string;
    status: Status;
    allowedTransitions: Status[];
    missingVerified: string[];
    requestedAmount: number;
    approvedAmount: number | null;
    interestRate: number | null;
    bankReference: string | null;
    scheme: { minAmount: number; maxAmount: number; interestRateMin: number; interestRateMax: number };
  };
  isAdmin: boolean;
}) {
  const [target, setTarget] = useState<Status | null>(null);
  const allowed = app.allowedTransitions;
  const blockedSubmit = allowed.includes("SUBMITTED_TO_BANK") && app.missingVerified.length > 0;

  let idle: string | null = null;
  if (allowed.length === 0) {
    idle = app.status === "CLOSED"
      ? "This application is closed — no further steps."
      : isAdmin ? "No further steps are available." : "Waiting for an admin to record the bank's decision.";
  }

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><ArrowRight className="size-4 text-primary" />Next step</h2>
      <p className="mb-4 text-sm text-muted-foreground">Currently <b className="font-medium text-foreground">{APP_STATUS_LABEL[app.status]}</b>.</p>
      {idle ? (
        <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground"><Lock className="size-4" />{idle}</p>
      ) : (
        <div className="grid gap-2">
          {blockedSubmit && (
            <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <span>
                Submit is locked until every required document is verified. Not verified yet:{" "}
                <b className="font-medium">{app.missingVerified.map((t) => DOC_TYPE_LABEL[t] ?? t).join(", ")}</b>.
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {allowed.map((to) => {
              const m = META[to];
              const disabled = to === "SUBMITTED_TO_BANK" && blockedSubmit;
              return (
                <Button
                  key={to}
                  variant={m.destructive ? "outline" : "default"}
                  className={cn(m.destructive && "text-destructive")}
                  disabled={disabled}
                  onClick={() => setTarget(to)}
                >
                  <m.icon />{m.label}
                </Button>
              );
            })}
          </div>
        </div>
      )}
      {target && <TransitionDialog app={app} to={target} onClose={() => setTarget(null)} />}
    </section>
  );
}

function TransitionDialog({ app, to, onClose }: { app: Parameters<typeof NextStepPanel>[0]["app"]; to: Status; onClose: () => void }) {
  const m = META[to];
  const { run, pending } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const reasonRequired = to === "REJECTED" || (to === "CLOSED" && EARLY_CLOSE.includes(app.status));
  const defaultRate = app.scheme.interestRateMin;
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !pending) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><m.icon className={cn("size-4", m.destructive ? "text-destructive" : "text-primary")} />{m.label}</DialogTitle>
          <DialogDescription>{m.description}</DialogDescription>
        </DialogHeader>
        <form
          id="transition-form"
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
            const res = await run(
              () => transitionApplicationAction({
                id: app.id, to, note: f.note, reason: f.reason, bankReference: f.bankReference,
                approvedAmount: f.approvedAmount, interestRate: f.interestRate, disbursedAmount: f.disbursedAmount,
              }),
              { success: `Moved to ${APP_STATUS_LABEL[to]?.toLowerCase()}`, onSuccess: onClose },
            );
            setErrors(res.ok ? {} : res.fieldErrors ?? {});
          }}
        >
          {to === "SUBMITTED_TO_BANK" && (
            <Field label="Bank reference / login ID" htmlFor="tr-ref" error={errors.bankReference} hint="Optional — the bank's file or login number, if issued.">
              <Input id="tr-ref" name="bankReference" maxLength={60} defaultValue={app.bankReference ?? ""} />
            </Field>
          )}
          {to === "APPROVED" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Approved amount (₹)" htmlFor="tr-amt" error={errors.approvedAmount} hint={`Up to ${formatINR(app.scheme.maxAmount)}`} required>
                <Input id="tr-amt" name="approvedAmount" type="number" min={1} max={app.scheme.maxAmount} defaultValue={app.requestedAmount} required />
              </Field>
              <Field label="Interest rate (% p.a.)" htmlFor="tr-rate" error={errors.interestRate} hint={`${app.scheme.interestRateMin}% – ${app.scheme.interestRateMax}%`} required>
                <Input id="tr-rate" name="interestRate" type="number" step="0.01" min={app.scheme.interestRateMin} max={app.scheme.interestRateMax} defaultValue={defaultRate} required />
              </Field>
              <Field label="Sanction reference" htmlFor="tr-ref2" className="sm:col-span-2" hint="Optional">
                <Input id="tr-ref2" name="bankReference" maxLength={60} defaultValue={app.bankReference ?? ""} />
              </Field>
            </div>
          )}
          {to === "DISBURSED" && (
            <Field label="Disbursed amount (₹)" htmlFor="tr-disb" error={errors.disbursedAmount} hint={app.approvedAmount ? `Approved: ${formatINR(app.approvedAmount)}` : undefined} required>
              <Input id="tr-disb" name="disbursedAmount" type="number" min={1} max={app.approvedAmount ?? undefined} defaultValue={app.approvedAmount ?? ""} required />
            </Field>
          )}
          {(to === "REJECTED" || to === "CLOSED") && (
            <Field
              label={to === "REJECTED" ? "Rejection reason" : "Reason for closing"}
              htmlFor="tr-reason"
              error={errors.reason}
              required={reasonRequired}
              hint={reasonRequired ? undefined : "Optional"}
            >
              <Textarea id="tr-reason" name="reason" rows={3} maxLength={500} required={reasonRequired} placeholder={to === "REJECTED" ? "e.g. CIBIL score below the bank's cut-off" : "e.g. Customer no longer needs the loan"} />
            </Field>
          )}
          <Field label="Note" htmlFor="tr-note" error={errors.note} hint="Optional — saved in the status history.">
            <Textarea id="tr-note" name="note" rows={2} maxLength={1000} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form="transition-form" variant={m.destructive ? "destructive" : "default"} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}{m.label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
