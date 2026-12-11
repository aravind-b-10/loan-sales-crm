import type { Metadata } from "next";
import { CalendarClock, UserSquare2 } from "lucide-react";
import { requireStaff } from "@/server/auth/session";
import { listMyLeads, MY_LEAD_TABS, queueCounts, getCallQueue, type MyLeadTab } from "@/server/services/calls";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchInput, TabFilter } from "@/components/shared/url-filters";
import { Pill } from "@/components/shared/status-badge";
import { StartCallingButton } from "@/features/calls/components/call-panel";
import { LeadCallRow } from "@/features/calls/components/call-widgets";
import { formatDateTime, formatNumber } from "@/lib/format";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "My leads" };

const TAB_LABEL: Record<MyLeadTab, string> = {
  open: "All open", interested: "Interested", not_interested: "Not interested", follow_up: "Follow-up",
  contacted: "Contacted", new_today: "New today", converted: "Converted",
};

export default async function StaffLeadsPage({ searchParams }: PageProps<"/staff/leads">) {
  const actor = await requireStaff();
  const sp = await searchParams;
  const rawTab = str(sp, "tab");
  const tab = (MY_LEAD_TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as MyLeadTab) : "open";
  const q = str(sp, "q");
  const [data, queue, [first]] = await Promise.all([
    listMyLeads(actor, { tab, q, page: num(sp, "page") }),
    queueCounts(actor),
    getCallQueue(actor, { limit: 1 }),
  ]);
  const now = new Date();
  return (
    <>
      <PageHeader
        title="My leads"
        description={`${formatNumber(data.total)} ${TAB_LABEL[tab].toLowerCase()} lead${data.total === 1 ? "" : "s"}${q ? ` matching “${q}”` : ""}`}
        actions={<StartCallingButton href={first ? `/staff/leads/${first.lead.id}` : null} label={queue.total ? `Call next (${queue.total})` : "Queue empty"} className="h-10 text-sm" />}
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabFilter name="tab" options={MY_LEAD_TABS.map((t) => ({ value: t, label: TAB_LABEL[t], count: data.counts[t] }))} />
        <SearchInput placeholder="Name, phone or city" className="w-full lg:w-72" />
      </div>
      {data.rows.length === 0 ? (
        <EmptyState icon={UserSquare2} title="No leads here" description={q ? "Try a different search." : "Leads assigned to you will appear in these tabs as you work them."} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
          {data.rows.map((l) => {
            const overdue = l.nextFollowUp && l.nextFollowUp < now;
            return (
              <LeadCallRow
                key={l.id}
                lead={l}
                href={`/staff/leads/${l.id}`}
                badge={l.nextFollowUp ? (
                  <Pill tone={overdue ? "danger" : "warning"} dot={false} className="h-5 px-2 font-normal">
                    <CalendarClock className="size-3" />{formatDateTime(l.nextFollowUp)}
                  </Pill>
                ) : undefined}
              />
            );
          })}
        </ul>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
