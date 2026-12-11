"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Landmark, Loader2, Plus } from "lucide-react";
import type { ActiveScheme } from "@/server/services/banks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { Pill } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatINR, formatINRCompact } from "@/lib/format";
import { DOC_TYPE_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { createApplicationAction } from "../actions";

export function CreateApplicationDialog({ lead, schemes, basePath, size = "default" }: {
  lead: { id: string; name: string; loanType: string | null; loanAmount: number | null };
  schemes: ActiveScheme[];
  basePath: string;
  size?: "sm" | "default";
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
      <Button size={size} onClick={() => setOpen(true)}><Plus />New application</Button>
      <Dialog open={open} onOpenChange={(o) => { if (pending) return; setOpen(o); if (!o) reset(); }}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-4 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New loan application</DialogTitle>
            <DialogDescription>
              For {lead.name}{lead.loanType ? ` · wants a ${LOAN_TYPE_LABEL[lead.loanType]?.toLowerCase()} loan` : ""}{lead.loanAmount ? ` of ${formatINRCompact(lead.loanAmount)}` : ""}. The required documents are added to the lead&apos;s checklist.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">1. Choose a scheme</p>
            {lead.loanType && (
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch checked={showAll} onCheckedChange={setShowAll} size="sm" />
                Show all loan types
              </label>
            )}
          </div>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            {visible.length === 0 ? (
              <EmptyState
                icon={Landmark}
                title="No active schemes"
                description={lead.loanType && !showAll ? `No active scheme for ${LOAN_TYPE_LABEL[lead.loanType]} loans — show all types or ask an admin to add one.` : "Ask an admin to add or activate a scheme."}
                className="py-8"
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
                        className={cn(
                          "w-full rounded-xl border p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5",
                          selected && "border-primary bg-primary/8 ring-1 ring-primary/40",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-medium">
                            {selected ? <CheckCircle2 className="size-4 text-primary" /> : <span className="size-4 rounded-full border" />}
                            {s.name}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{s.bank.name}</span>
                            <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[s.loanType]}</Pill>
                          </span>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 pl-6 text-xs sm:grid-cols-4">
                          <span><span className="text-muted-foreground">Rate </span><b className="font-medium">{s.interestRateMin}–{s.interestRateMax}%</b></span>
                          <span><span className="text-muted-foreground">Amount </span><b className="font-medium">{formatINRCompact(s.minAmount)}–{formatINRCompact(s.maxAmount)}</b></span>
                          <span><span className="text-muted-foreground">Tenure </span><b className="font-medium">{s.minTenureMonths}–{s.maxTenureMonths} mo</b></span>
                          <span><span className="text-muted-foreground">Fee </span><b className="font-medium">{s.processingFeePct}%</b></span>
                        </div>
                        {selected && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6">
                            <FileText className="size-3.5 text-muted-foreground" />
                            {s.requiredDocuments.map((d) => (
                              <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>
                            ))}
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className={cn("grid gap-3 sm:grid-cols-2", !scheme && "pointer-events-none opacity-50")} aria-disabled={!scheme}>
            <p className="text-sm font-medium sm:col-span-2">2. Amount and tenure</p>
            <Field label="Requested amount (₹)" htmlFor="app-amount" error={amountErr ?? errors.requestedAmount} hint={scheme ? `${formatINR(scheme.minAmount)} – ${formatINR(scheme.maxAmount)}` : undefined} required>
              <Input id="app-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!scheme} placeholder="500000" aria-invalid={!!amountErr} />
            </Field>
            <Field label="Tenure (months)" htmlFor="app-tenure" error={tenureErr ?? errors.tenureMonths} hint={scheme ? `${scheme.minTenureMonths} – ${scheme.maxTenureMonths} months` : undefined} required>
              <Input id="app-tenure" type="number" min={scheme?.minTenureMonths} max={scheme?.maxTenureMonths} value={tenure} onChange={(e) => setTenure(e.target.value)} disabled={!scheme} aria-invalid={!!tenureErr} />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button
              disabled={pending || !scheme || !amount || !tenure || !!amountErr || !!tenureErr}
              onClick={async () => {
                const res = await run(
                  () => createApplicationAction({ leadId: lead.id, schemeId, requestedAmount: amount, tenureMonths: tenure }),
                  {
                    success: (d) => `Application ${d.applicationNo} created`,
                    onSuccess: (d) => { setOpen(false); reset(); router.push(`${basePath}/${d.id}`); },
                    refresh: false,
                  },
                );
                if (!res.ok) setErrors(res.fieldErrors ?? {});
              }}
            >
              {pending && <Loader2 className="animate-spin" />}Create application
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
