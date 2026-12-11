import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Landmark, Phone } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { getApplication } from "@/server/services/applications";
import { NotFoundError } from "@/server/errors";
import { MCard, MobilePage, MSection } from "@/components/mobile/mobile-page";
import { AppStatusBadge, Pill } from "@/components/shared/status-badge";
import { NextStepMobile } from "@/features/mobile/applications-mobile";
import { MobileDocumentChecklist } from "@/features/mobile/documents-mobile";
import { formatDate, formatDateTime, formatINR, formatINRCompact, formatPhone } from "@/lib/format";
import { APP_STATUS_LABEL, DOC_TYPE_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Application" };

const MAIN_PATH = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "DISBURSED", "CLOSED"];
const REJECTED_PATH = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "REJECTED"];

export default async function MobileApplication({ params }: PageProps<"/mobile/admin/applications/[id]">) {
  const { id } = await params;
  const actor = await requireAdmin();
  let app;
  try {
    app = await getApplication(actor, id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }

  const facts = [
    ["Requested", formatINR(app.requestedAmount), `${app.tenureMonths} months`],
    ["Approved", formatINR(app.approvedAmount), app.interestRate ? `@ ${app.interestRate}% p.a.` : app.approvedAt ? "" : "Awaiting decision"],
    ["Disbursed", formatINR(app.disbursedAmount), app.disbursedAt ? formatDate(app.disbursedAt) : ""],
    ["Owner", app.owner.name + (app.owner.isActive ? "" : " (inactive)"), ""],
    ["Bank reference", app.bankReference ?? "—", app.submittedAt ? `Submitted ${formatDate(app.submittedAt)}` : ""],
    ["Created", formatDate(app.createdAt), ""],
  ];
  const path = app.status === "REJECTED" ? REJECTED_PATH : MAIN_PATH;
  const idx = path.indexOf(app.status);
  const history = [...app.history].reverse();
  const s = app.scheme;

  return (
    <MobilePage title={app.applicationNo} subtitle={`${app.lead.name} · ${APP_STATUS_LABEL[app.status]}`} back="/mobile/admin/applications">
      <MCard className="mb-4 overflow-hidden p-0">
        <div className="h-1.5 bg-brand" />
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link href={`/mobile/admin/leads/${app.lead.id}`} className="block truncate text-lg font-semibold text-primary">{app.lead.name}</Link>
              <p className="text-sm text-muted-foreground">{formatPhone(app.lead.phone)}{app.lead.city ? ` · ${app.lead.city}` : ""}</p>
            </div>
            <AppStatusBadge status={app.status} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <Landmark className="size-3.5" />{app.bank.name} · {s.name}
            <Pill tone="info" dot={false}>{LOAN_TYPE_LABEL[s.loanType]}</Pill>
          </p>
          {app.rejectionReason && (
            <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"><b className="font-semibold">Rejected by bank:</b> {app.rejectionReason}</p>
          )}
          <a href={`tel:+91${app.lead.phone}`} className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary/10 font-medium text-primary active:scale-[0.99]"><Phone className="size-4.5" />Call {formatPhone(app.lead.phone)}</a>
          <ol className="-mx-4 mt-4 flex gap-1 overflow-x-auto px-4 pb-1 text-xs scrollbar-none" aria-label="Application progress">
            {path.map((st, i) => {
              const done = i < idx || (app.status === "CLOSED" && i === idx);
              const current = i === idx && app.status !== "CLOSED";
              return (
                <li key={st} className="flex shrink-0 items-center gap-1">
                  <span
                    className={cn(
                      "rounded-full px-2 py-1 font-medium whitespace-nowrap",
                      done && "bg-primary/12 text-primary",
                      current && (st === "REJECTED" ? "bg-destructive text-white" : "bg-primary text-primary-foreground"),
                      !done && !current && "bg-muted text-muted-foreground",
                    )}
                  >
                    {APP_STATUS_LABEL[st]}
                  </span>
                  {i < path.length - 1 && <span className="h-px w-2 bg-border" />}
                </li>
              );
            })}
          </ol>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {facts.map(([k, v, sub]) => (
              <div key={k} className="min-w-0 rounded-xl bg-muted/50 p-2.5">
                <dt className="text-[0.7rem] text-muted-foreground">{k}</dt>
                <dd className="truncate text-sm font-medium tabular-nums">{v}</dd>
                {sub && <dd className="truncate text-[0.7rem] text-muted-foreground">{sub}</dd>}
              </div>
            ))}
          </dl>
        </div>
      </MCard>

      <MSection title="Next step">
        <NextStepMobile
          app={{
            id: app.id, status: app.status, allowedTransitions: app.allowedTransitions, missingVerified: app.missingVerified,
            requestedAmount: app.requestedAmount, approvedAmount: app.approvedAmount, interestRate: app.interestRate, bankReference: app.bankReference,
            scheme: { minAmount: s.minAmount, maxAmount: s.maxAmount, interestRateMin: s.interestRateMin, interestRateMax: s.interestRateMax },
          }}
        />
      </MSection>

      <MSection title="Required documents">
        <MobileDocumentChecklist
          documents={app.lead.documents}
          requiredTypes={s.requiredDocuments}
          applicationId={app.status === "CLOSED" ? undefined : app.id}
          canUpload={app.canManageDocs && app.status !== "CLOSED"}
          customer={app.lead.name}
          emptyText="This scheme has no required documents."
        />
      </MSection>

      <MSection title="Status history">
        {history.length === 0 ? <p className="px-1 text-sm text-muted-foreground">No status changes recorded.</p> : (
          <ol className="relative ml-2 border-l pl-4">
            {history.map((h, i) => (
              <li key={h.id} className="relative pb-4 last:pb-0">
                <span className={cn("absolute top-1.5 -left-[1.36rem] size-2.5 rounded-full ring-4 ring-background", i === 0 ? "bg-primary" : "bg-muted-foreground/60")} />
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  {h.fromStatus ? (
                    <><AppStatusBadge status={h.fromStatus} /><span className="text-muted-foreground">→</span><AppStatusBadge status={h.toStatus} /></>
                  ) : (
                    <><span>Created as</span><AppStatusBadge status={h.toStatus} /></>
                  )}
                </div>
                {h.note && <p className="mt-1.5 rounded-lg bg-muted/60 px-3 py-2 text-sm">{h.note}</p>}
                <p className="mt-1 flex items-center gap-1 text-[0.7rem] text-muted-foreground">
                  <Clock className="size-3" />{formatDateTime(h.createdAt)} IST · {h.changedBy.name}{h.changedBy.role === "ADMIN" ? " (admin)" : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </MSection>

      <MSection title="Scheme">
        <MCard>
          <p className="font-medium">{s.name}</p>
          <p className="mb-3 text-sm text-muted-foreground">
            {app.bank.name}{app.bank.contactName ? ` · ${app.bank.contactName}` : ""}
          </p>
          {app.bank.contactPhone && (
            <a href={`tel:+91${app.bank.contactPhone}`} className="mb-3 flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium"><Phone className="size-4" />Call bank · {app.bank.contactPhone}</a>
          )}
          <dl className="grid grid-cols-2 gap-2">
            {[
              ["Interest", `${s.interestRateMin}% – ${s.interestRateMax}%`],
              ["Amount", `${formatINRCompact(s.minAmount)} – ${formatINRCompact(s.maxAmount)}`],
              ["Tenure", `${s.minTenureMonths} – ${s.maxTenureMonths} months`],
              ["Processing fee", `${s.processingFeePct}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-muted/50 p-2.5">
                <dt className="text-[0.7rem] text-muted-foreground">{k}</dt>
                <dd className="truncate text-sm font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {s.requiredDocuments.map((d) => <span key={d} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{DOC_TYPE_LABEL[d]}</span>)}
          </div>
        </MCard>
      </MSection>
    </MobilePage>
  );
}
