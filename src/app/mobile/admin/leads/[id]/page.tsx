import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Phone } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { getLead } from "@/server/services/leads";
import { listActiveStaff } from "@/server/services/employees";
import { listActiveSchemes } from "@/server/services/banks";
import { NotFoundError } from "@/server/errors";
import { MCard, MobilePage, MSection } from "@/components/mobile/mobile-page";
import { AppStatusBadge, LeadStatusBadge, OutcomeBadge, Pill } from "@/components/shared/status-badge";
import { LeadActionsMobile } from "@/features/mobile/lead-detail-mobile";
import { CreateApplicationMobile } from "@/features/mobile/applications-mobile";
import { MobileDocumentChecklist } from "@/features/mobile/documents-mobile";
import { canOfferApplication } from "@/features/applications/components/create-application";
import { formatDateTime, formatINR, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { EMPLOYMENT_LABEL, LEAD_STATUS_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";

export const metadata: Metadata = { title: "Lead" };

export default async function MobileLead({ params }: PageProps<"/mobile/admin/leads/[id]">) {
  const { id } = await params;
  const actor = await requireAdmin();
  let lead;
  try {
    lead = await getLead(actor, id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const canApply = canOfferApplication(lead);
  const [staff, schemes] = await Promise.all([listActiveStaff(), canApply ? listActiveSchemes() : Promise.resolve([])]);
  const open = lead.status !== "CLOSED" && lead.status !== "CONVERTED";
  const now = new Date();
  const facts = [
    ["Requirement", lead.loanType ? LOAN_TYPE_LABEL[lead.loanType] : "—"],
    ["Amount", formatINRCompact(lead.loanAmount)],
    ["Employment", lead.employmentType ? EMPLOYMENT_LABEL[lead.employmentType] : "—"],
    ["Income / mo", formatINRCompact(lead.monthlyIncome)],
    ["Assigned to", lead.assignedTo?.name ?? "Unassigned"],
    ["Source", lead.source],
  ];
  return (
    <MobilePage title={lead.name} subtitle={LEAD_STATUS_LABEL[lead.status]} back="/mobile/admin/leads">
      <MCard className="mb-4 overflow-hidden p-0">
        <div className="h-1.5 bg-brand" />
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-lg font-semibold">{lead.name}</p>
              <p className="text-sm text-muted-foreground">{formatPhone(lead.phone)}{lead.city ? ` · ${lead.city}` : ""}</p>
            </div>
            <LeadStatusBadge status={lead.status} />
          </div>
          <a href={`tel:+91${lead.phone}`} className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground active:scale-[0.99]"><Phone className="size-4.5" />Call {formatPhone(lead.phone)}</a>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {facts.map(([k, v]) => (
              <div key={k} className="rounded-xl bg-muted/50 p-2.5">
                <dt className="text-[0.7rem] text-muted-foreground">{k}</dt>
                <dd className="truncate text-sm font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </MCard>
      <div className="mb-6">
        <LeadActionsMobile lead={lead} staff={staff} canAssign={open} canClose={open} canDelete={lead.callCount === 0 && lead.applications.length === 0} />
      </div>

      {(lead.applications.length > 0 || canApply) && (
        <MSection title="Applications">
          <div className="grid gap-2">
            {canApply && (
              <CreateApplicationMobile lead={{ id: lead.id, name: lead.name, loanType: lead.loanType, loanAmount: lead.loanAmount }} schemes={schemes} />
            )}
            {lead.applications.map((a) => (
              <Link key={a.id} href={`/mobile/admin/applications/${a.id}`} className="rounded-2xl border bg-card p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{a.applicationNo}</p><AppStatusBadge status={a.status} /></div>
                <p className="mt-1 text-xs text-muted-foreground">{a.bank.name} · {a.scheme.name} · {formatINR(a.requestedAmount)}</p>
              </Link>
            ))}
          </div>
        </MSection>
      )}

      <MSection title="Documents">
        <MobileDocumentChecklist documents={lead.documents} canUpload={lead.status !== "CLOSED"} customer={lead.name} />
      </MSection>

      {lead.followUps.length > 0 && (
        <MSection title="Follow-ups">
          <div className="grid gap-2">
            {lead.followUps.slice(0, 5).map((f) => (
              <MCard key={f.id} className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0"><p className="text-sm font-medium">{formatDateTime(f.dueAt)}</p>{f.note && <p className="truncate text-xs text-muted-foreground">{f.note}</p>}</div>
                {f.status === "PENDING" ? <Pill tone={f.dueAt < now ? "danger" : "warning"}>{f.dueAt < now ? "Overdue" : "Pending"}</Pill> : <Pill tone="success">Done</Pill>}
              </MCard>
            ))}
          </div>
        </MSection>
      )}

      <MSection title={`Calls (${lead.callCount})`}>
        {lead.callLogs.length === 0 ? <p className="px-1 text-sm text-muted-foreground">Not called yet.</p> : (
          <ol className="relative ml-2 border-l pl-4">
            {lead.callLogs.slice(0, 15).map((c) => (
              <li key={c.id} className="relative pb-4 last:pb-0">
                <span className="absolute top-1.5 -left-[1.36rem] size-2.5 rounded-full bg-primary ring-4 ring-background" />
                <div className="flex items-center gap-2"><OutcomeBadge outcome={c.outcome} /><span className="text-xs text-muted-foreground">{formatRelative(c.calledAt)}</span></div>
                {c.remarks && <p className="mt-1 text-sm">{c.remarks}</p>}
                <p className="text-[0.7rem] text-muted-foreground">{c.user.name} · {formatDateTime(c.calledAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </MSection>
    </MobilePage>
  );
}
