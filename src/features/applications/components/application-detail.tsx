import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, History, IndianRupee, Landmark, Percent, Phone, Receipt, UserRound } from "lucide-react";
import type { ApplicationDetail } from "@/server/services/applications";
import { AppStatusBadge, Pill } from "@/components/shared/status-badge";
import { DocumentChecklist } from "@/features/documents/components/document-checklist";
import { formatDate, formatDateTime, formatINR, formatINRCompact, formatPhone } from "@/lib/format";
import { APP_STATUS_LABEL, DOC_TYPE_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { NextStepPanel } from "./next-step-panel";

const MAIN_PATH = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "DISBURSED", "CLOSED"] as const;

/** Full application view, shared by the admin and staff portals (actions are role-driven by the service). */
export function ApplicationView({ app, isAdmin, backHref, backLabel, leadHref }: {
  app: ApplicationDetail;
  isAdmin: boolean;
  backHref: string;
  backLabel: string;
  leadHref: string;
}) {
  return (
    <>
      <Link href={backHref} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />{backLabel}</Link>
      <ApplicationHeader app={app} leadHref={leadHref} />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="grid content-start gap-6">
          <NextStepPanel
            isAdmin={isAdmin}
            app={{
              id: app.id, status: app.status, allowedTransitions: app.allowedTransitions, missingVerified: app.missingVerified,
              requestedAmount: app.requestedAmount, approvedAmount: app.approvedAmount, interestRate: app.interestRate, bankReference: app.bankReference,
              scheme: { minAmount: app.scheme.minAmount, maxAmount: app.scheme.maxAmount, interestRateMin: app.scheme.interestRateMin, interestRateMax: app.scheme.interestRateMax },
            }}
          />
          <DocumentChecklist
            title="Required documents"
            documents={app.lead.documents}
            requiredTypes={app.scheme.requiredDocuments}
            applicationId={app.status === "CLOSED" ? undefined : app.id}
            isAdmin={isAdmin}
            canUpload={app.canManageDocs && app.status !== "CLOSED"}
            customer={app.lead.name}
          />
        </div>
        <div className="grid content-start gap-6">
          <StatusTimeline app={app} />
          <SchemeCard app={app} />
        </div>
      </div>
    </>
  );
}

function ApplicationHeader({ app, leadHref }: { app: ApplicationDetail; leadHref: string }) {
  const stats = [
    { icon: IndianRupee, label: "Requested", value: formatINR(app.requestedAmount), sub: `${app.tenureMonths} months` },
    { icon: IndianRupee, label: "Approved", value: formatINR(app.approvedAmount), sub: app.interestRate ? `@ ${app.interestRate}% p.a.` : app.approvedAt ? "" : "Awaiting decision" },
    { icon: IndianRupee, label: "Disbursed", value: formatINR(app.disbursedAmount), sub: app.disbursedAt ? formatDate(app.disbursedAt) : "" },
    { icon: UserRound, label: "Owner", value: app.owner.name + (app.owner.isActive ? "" : " (inactive)"), sub: "" },
    { icon: Receipt, label: "Bank reference", value: app.bankReference ?? "—", sub: app.submittedAt ? `Submitted ${formatDate(app.submittedAt)}` : "" },
    { icon: CalendarDays, label: "Created", value: formatDate(app.createdAt), sub: "" },
  ];
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="h-1.5 bg-brand" />
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight tabular-nums">{app.applicationNo}</h1>
            <AppStatusBadge status={app.status} />
          </div>
          <p className="mt-1.5 text-sm">
            <Link href={leadHref} className="font-medium hover:text-primary hover:underline">{app.lead.name}</Link>
            <a href={`tel:+91${app.lead.phone}`} className="ml-2 inline-flex items-center gap-1 text-muted-foreground hover:text-primary"><Phone className="size-3.5" />{formatPhone(app.lead.phone)}</a>
            {app.lead.city && <span className="text-muted-foreground"> · {app.lead.city}</span>}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Landmark className="size-3.5" />{app.bank.name} · {app.scheme.name}
            <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[app.scheme.loanType]}</Pill>
          </p>
          {app.rejectionReason && (
            <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"><b className="font-semibold">Rejected by bank:</b> {app.rejectionReason}</p>
          )}
        </div>
        <StageStepper status={app.status} />
      </div>
      <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((d) => (
          <div key={d.label} className="bg-card p-4">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><d.icon className="size-3.5" />{d.label}</dt>
            <dd className="mt-1 truncate text-sm font-medium tabular-nums">{d.value}</dd>
            {d.sub && <dd className="truncate text-xs text-muted-foreground">{d.sub}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

function StageStepper({ status }: { status: ApplicationDetail["status"] }) {
  const rejected = status === "REJECTED";
  const path: string[] = rejected ? ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "REJECTED"] : [...MAIN_PATH];
  const idx = path.indexOf(status);
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs" aria-label="Application progress">
      {path.map((s, i) => {
        const done = i < idx || (status === "CLOSED" && i === idx);
        const current = i === idx && status !== "CLOSED";
        return (
          <li key={s} className="flex items-center gap-1">
            <span
              className={cn(
                "rounded-full px-2 py-1 font-medium whitespace-nowrap",
                done && "bg-primary/12 text-primary",
                current && (s === "REJECTED" ? "bg-destructive text-white" : "bg-primary text-primary-foreground"),
                !done && !current && "bg-muted text-muted-foreground",
              )}
            >
              {APP_STATUS_LABEL[s]}
            </span>
            {i < path.length - 1 && <span className="h-px w-3 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}

function StatusTimeline({ app }: { app: ApplicationDetail }) {
  const items = [...app.history].reverse();
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <h2 className="mb-4 flex items-center gap-2 font-semibold"><History className="size-4 text-primary" />Status history</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No status changes recorded.</p>
      ) : (
        <ol className="relative ml-1.5 border-l pl-5">
          {items.map((h, i) => (
            <li key={h.id} className="relative pb-5 last:pb-0">
              <span className={cn("absolute top-1.5 -left-[1.62rem] size-2.5 rounded-full ring-4 ring-card", i === 0 ? "bg-primary" : "bg-muted-foreground/60")} />
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                {h.fromStatus ? (
                  <><AppStatusBadge status={h.fromStatus} /><span className="text-muted-foreground">→</span><AppStatusBadge status={h.toStatus} /></>
                ) : (
                  <><span>Created as</span><AppStatusBadge status={h.toStatus} /></>
                )}
              </div>
              {h.note && <p className="mt-1.5 rounded-lg bg-muted/60 px-3 py-2 text-sm">{h.note}</p>}
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="size-3" />{formatDateTime(h.createdAt)} IST · {h.changedBy.name}{h.changedBy.role === "ADMIN" ? " (admin)" : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function SchemeCard({ app }: { app: ApplicationDetail }) {
  const s = app.scheme;
  const rows = [
    { icon: Percent, label: "Interest", value: `${s.interestRateMin}% – ${s.interestRateMax}%` },
    { icon: IndianRupee, label: "Amount", value: `${formatINRCompact(s.minAmount)} – ${formatINRCompact(s.maxAmount)}` },
    { icon: CalendarDays, label: "Tenure", value: `${s.minTenureMonths} – ${s.maxTenureMonths} months` },
    { icon: Receipt, label: "Processing fee", value: `${s.processingFeePct}%` },
  ];
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs">
      <h2 className="mb-1 flex items-center gap-2 font-semibold"><Landmark className="size-4 text-primary" />{s.name}</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        {app.bank.name}
        {app.bank.contactName ? ` · ${app.bank.contactName}` : ""}
        {app.bank.contactPhone ? ` · ${app.bank.contactPhone}` : ""}
      </p>
      <dl className="grid grid-cols-2 gap-3">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><r.icon className="size-3.5" />{r.label}</dt>
            <dd className="text-sm font-medium tabular-nums">{r.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {s.requiredDocuments.map((d) => <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>)}
      </div>
    </section>
  );
}
