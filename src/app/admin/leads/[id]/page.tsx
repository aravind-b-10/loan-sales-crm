import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { getLead } from "@/server/services/leads";
import { listActiveStaff } from "@/server/services/employees";
import { NotFoundError } from "@/server/errors";
import { LeadApplications, LeadFollowUps, LeadHeader, LeadTimeline } from "@/features/leads/components/lead-detail";
import { AssignLeadControl, CloseLeadButton, DeleteLeadButton, EditLeadButton } from "@/features/leads/components/lead-actions";
import { CreateApplicationButton } from "@/features/applications/components/create-application";
import { DocumentChecklist } from "@/features/documents/components/document-checklist";

export const metadata: Metadata = { title: "Lead" };

async function load(id: string) {
  const actor = await requireAdmin();
  try {
    return { actor, lead: await getLead(actor, id) };
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
}

export default async function AdminLeadPage({ params }: PageProps<"/admin/leads/[id]">) {
  const { id } = await params;
  const { lead } = await load(id);
  const staff = await listActiveStaff();
  const open = lead.status !== "CLOSED";
  return (
    <>
      <Link href="/admin/leads" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Leads</Link>
      <LeadHeader
        lead={lead}
        actions={
          <>
            <EditLeadButton lead={lead} isAdmin />
            {open && lead.status !== "CONVERTED" && <CloseLeadButton leadId={lead.id} />}
            {lead.callCount === 0 && lead.applications.length === 0 && <DeleteLeadButton leadId={lead.id} />}
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="grid content-start gap-6">
          <LeadApplications lead={lead} basePath="/admin/applications" action={<CreateApplicationButton lead={lead} basePath="/admin/applications" size="sm" />} />
          <LeadTimeline lead={lead} />
        </div>
        <div className="grid content-start gap-6">
          {open && lead.status !== "CONVERTED" && (
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="mb-3 font-semibold">Assignment</h2>
              <AssignLeadControl leadId={lead.id} currentId={lead.assignedToId} staff={staff} />
            </section>
          )}
          <LeadFollowUps lead={lead} />
          <DocumentChecklist documents={lead.documents} isAdmin canUpload={open} customer={lead.name} />
          {lead.notes && (
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="mb-2 font-semibold">Notes</h2>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{lead.notes}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
