import Link from "next/link";
import { Briefcase, CalendarClock, FileText, History, IndianRupee, Mail, MapPin, Phone, PhoneCall, UserRound, Wallet } from "lucide-react";
import type { getLead } from "@/server/services/leads";
import { AppStatusBadge, DocStatusBadge, LeadStatusBadge, OutcomeBadge, Pill } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate, formatDateTime, formatINR, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { DOC_TYPE_LABEL, EMPLOYMENT_LABEL, LEAD_STATUS_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type LeadDetailData = Awaited<ReturnType<typeof getLead>>;

function Section({ title, icon: Icon, children, action, className }: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-xs", className)}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><Icon className="size-4 text-primary" />{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function LeadHeader({ lead, actions }: { lead: LeadDetailData; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 overflow-hidden rounded-2xl border bg-card shadow-xs">
      <div className="h-1.5 bg-brand" />
      <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/10 text-lg font-semibold text-primary">
            {lead.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{lead.name}</h1>
              <LeadStatusBadge status={lead.status} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              <a href={`tel:+91${lead.phone}`} className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary"><Phone className="size-3.5" />{formatPhone(lead.phone)}</a>
              {lead.altPhone && <a href={`tel:+91${lead.altPhone}`} className="inline-flex items-center gap-1.5 hover:text-primary"><Phone className="size-3.5" />{formatPhone(lead.altPhone)}</a>}
              {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1.5 hover:text-primary"><Mail className="size-3.5" />{lead.email}</a>}
              {lead.city && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{lead.city}</span>}
            </div>
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-3 lg:grid-cols-6">
        {[
          { icon: Wallet, label: "Requirement", value: lead.loanType ? LOAN_TYPE_LABEL[lead.loanType] : "—" },
          { icon: IndianRupee, label: "Amount", value: formatINRCompact(lead.loanAmount) },
          { icon: Briefcase, label: "Employment", value: lead.employmentType ? EMPLOYMENT_LABEL[lead.employmentType] : "—" },
          { icon: IndianRupee, label: "Monthly income", value: formatINRCompact(lead.monthlyIncome) },
          { icon: UserRound, label: "Assigned to", value: lead.assignedTo ? `${lead.assignedTo.name}${lead.assignedTo.isActive ? "" : " (inactive)"}` : "Unassigned" },
          { icon: PhoneCall, label: "Calls", value: `${lead.callCount}${lead.lastCalledAt ? ` · ${formatRelative(lead.lastCalledAt)}` : ""}` },
        ].map((d) => (
          <div key={d.label} className="bg-card p-4">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><d.icon className="size-3.5" />{d.label}</dt>
            <dd className="mt-1 truncate text-sm font-medium">{d.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

type TimelineItem = { at: Date; kind: "call" | "status" | "assign" | "note"; title: React.ReactNode; body?: React.ReactNode; by?: string | null };

export function LeadTimeline({ lead }: { lead: LeadDetailData }) {
  const items: TimelineItem[] = [
    ...lead.callLogs.map((c) => ({
      at: c.calledAt, kind: "call" as const, by: c.user.name,
      title: <span className="flex flex-wrap items-center gap-2">Call logged <OutcomeBadge outcome={c.outcome} />{c.durationSec ? <span className="text-xs text-muted-foreground">{Math.round(c.durationSec / 60)} min</span> : null}</span>,
      body: c.remarks,
    })),
    ...lead.history.filter((h) => h.action === "LEAD_STATUS").map((h) => ({
      at: h.createdAt, kind: "status" as const, by: h.user?.name,
      title: <span>Status <b>{LEAD_STATUS_LABEL[h.fromValue ?? ""] ?? h.fromValue ?? "—"}</b> → <b>{LEAD_STATUS_LABEL[h.toValue ?? ""] ?? h.toValue}</b></span>,
      body: (h.metadata as { reason?: string } | null)?.reason,
    })),
    ...lead.assignments.map((a) => ({
      at: a.createdAt, kind: "assign" as const, by: a.assignedBy.name,
      title: <span>{a.method === "AUTO" ? "Auto-assigned" : a.method === "REASSIGN" ? "Reassigned" : "Assigned"} to <b>{a.assignedTo.name}</b></span>,
    })),
    ...lead.history.filter((h) => h.action === "LEAD_CREATED" || h.action === "LEAD_IMPORTED").map((h) => ({
      at: h.createdAt, kind: "note" as const, by: h.user?.name, title: h.action === "LEAD_IMPORTED" ? "Imported from file" : "Lead created",
    })),
  ].sort((a, b) => +b.at - +a.at).slice(0, 60);

  const dot = { call: "bg-primary", status: "bg-violet-500", assign: "bg-sky-500", note: "bg-muted-foreground" };
  return (
    <Section title="Activity" icon={History}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <ol className="relative ml-1.5 border-l pl-5">
          {items.map((it, i) => (
            <li key={i} className="relative pb-5 last:pb-0">
              <span className={cn("absolute top-1.5 -left-[1.62rem] size-2.5 rounded-full ring-4 ring-card", dot[it.kind])} />
              <div className="text-sm">{it.title}</div>
              {it.body && <p className="mt-1 rounded-lg bg-muted/60 px-3 py-2 text-sm">{it.body}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(it.at)}{it.by ? ` · ${it.by}` : ""}</p>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export function LeadFollowUps({ lead, action }: { lead: LeadDetailData; action?: React.ReactNode }) {
  const now = new Date();
  return (
    <Section title="Follow-ups" icon={CalendarClock} action={action}>
      {lead.followUps.length === 0 ? <p className="text-sm text-muted-foreground">No follow-ups scheduled.</p> : (
        <ul className="grid gap-2">
          {lead.followUps.slice(0, 8).map((f) => {
            const overdue = f.status === "PENDING" && f.dueAt < now;
            return (
              <li key={f.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{formatDateTime(f.dueAt)}</p>
                  {f.note && <p className="truncate text-xs text-muted-foreground">{f.note}</p>}
                </div>
                {f.status === "PENDING" ? <Pill tone={overdue ? "danger" : "warning"}>{overdue ? "Overdue" : "Pending"}</Pill> : <Pill tone={f.status === "DONE" ? "success" : "neutral"}>{f.status === "DONE" ? "Done" : "Cancelled"}</Pill>}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export function LeadDocuments({ lead, action }: { lead: LeadDetailData; action?: React.ReactNode }) {
  return (
    <Section title="Documents" icon={FileText} action={action}>
      {lead.documents.length === 0 ? <p className="text-sm text-muted-foreground">Documents are requested when a loan application is created.</p> : (
        <ul className="grid gap-2">
          {lead.documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{DOC_TYPE_LABEL[d.type]}</p>
                <p className="truncate text-xs text-muted-foreground">{d.rejectionReason ? `Rejected: ${d.rejectionReason}` : d.uploadedAt ? `Uploaded ${formatRelative(d.uploadedAt)}` : "Not uploaded"}</p>
              </div>
              <DocStatusBadge status={d.status} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function LeadApplications({ lead, basePath, action }: { lead: LeadDetailData; basePath: string; action?: React.ReactNode }) {
  return (
    <Section title="Loan applications" icon={Wallet} action={action}>
      {lead.applications.length === 0 ? (
        <EmptyState icon={Wallet} title="No applications yet" description="Create one once the customer is interested and has picked a scheme." className="py-6" />
      ) : (
        <ul className="grid gap-2">
          {lead.applications.map((a) => (
            <li key={a.id}>
              <Link href={`${basePath}/${a.id}`} className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:border-primary/40 hover:bg-primary/5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{a.applicationNo} · {a.scheme.name}</p>
                  <p className="text-xs text-muted-foreground">{a.bank.name} · {formatINR(a.requestedAmount)} · {formatDate(a.createdAt)}</p>
                </div>
                <AppStatusBadge status={a.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
