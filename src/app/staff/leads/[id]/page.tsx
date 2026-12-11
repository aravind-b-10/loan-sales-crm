import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { requireStaff } from "@/server/auth/session";
import { getLead } from "@/server/services/leads";
import { queueCounts, todayProgress } from "@/server/services/calls";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { LeadApplications, LeadFollowUps, LeadHeader, LeadTimeline } from "@/features/leads/components/lead-detail";
import { CloseLeadButton, EditLeadButton } from "@/features/leads/components/lead-actions";
import { LogCallPanel, SkipLeadButton } from "@/features/calls/components/call-panel";
import { CallProgressStrip } from "@/features/calls/components/call-widgets";
import { CreateApplicationButton } from "@/features/applications/components/create-application";
import { DocumentChecklist } from "@/features/documents/components/document-checklist";

export const metadata: Metadata = { title: "Call lead" };

async function load(id: string) {
  const actor = await requireStaff();
  try {
    return { actor, lead: await getLead(actor, id) };
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    if (e instanceof ForbiddenError) return { actor, lead: null };
    throw e;
  }
}

export default async function StaffLeadPage({ params }: PageProps<"/staff/leads/[id]">) {
  const { id } = await params;
  const { actor, lead } = await load(id);
  if (!lead) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="This lead is not assigned to you"
        description="It may have been reassigned by your admin. Carry on with the next lead in your queue."
        action={<Link href="/staff" className={buttonVariants()}>Back to today</Link>}
        className="mt-10"
      />
    );
  }
  const [progress, queue] = await Promise.all([todayProgress(actor), queueCounts(actor)]);
  const pending = lead.followUps.filter((f) => f.status === "PENDING").sort((a, b) => +a.dueAt - +b.dueAt)[0];
  const open = lead.status !== "CLOSED" && lead.status !== "CONVERTED";

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link href="/staff/leads" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />My leads</Link>
        <Link href="/staff" className="text-sm text-muted-foreground hover:text-foreground">Today</Link>
      </div>
      <CallProgressStrip calls={progress.calls} target={progress.target} queue={queue.total} actions={<SkipLeadButton leadId={lead.id} />} />
      <LeadHeader
        lead={lead}
        actions={
          <>
            <EditLeadButton lead={lead} isAdmin={false} />
            {open && <CloseLeadButton leadId={lead.id} />}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_28rem]">
        <div className="xl:order-2">
          <LogCallPanel
            key={`${lead.id}:${lead.callCount}`}
            className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto"
            lead={{
              id: lead.id, name: lead.name, phone: lead.phone, altPhone: lead.altPhone, status: lead.status,
              pendingFollowUp: pending ? { dueAt: pending.dueAt.toISOString(), note: pending.note } : null,
            }}
          />
        </div>
        <div className="grid content-start gap-6 xl:order-1">
          {lead.notes && (
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="mb-2 font-semibold">Notes</h2>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{lead.notes}</p>
            </section>
          )}
          <LeadFollowUps lead={lead} />
          <DocumentChecklist documents={lead.documents} canUpload={lead.status !== "CLOSED"} customer={lead.name} />
          <LeadApplications lead={lead} basePath="/staff/applications" action={<CreateApplicationButton lead={lead} basePath="/staff/applications" size="sm" />} />
          <LeadTimeline lead={lead} />
        </div>
      </div>
    </>
  );
}
