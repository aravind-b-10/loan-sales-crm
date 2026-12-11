import type { Metadata } from "next";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { leadSources, listLeads } from "@/server/services/leads";
import { listActiveStaff, listAllStaff } from "@/server/services/employees";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { DateFilter, FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { buttonVariants } from "@/components/ui/button";
import { AddLeadButton, LeadsTable } from "@/features/leads/components/leads-table";
import { LEAD_STATUS_LABEL, LOAN_TYPE_LABEL } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { dateKey, num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const [data, activeStaff, allStaff, sources] = await Promise.all([
    listLeads(actor, {
      q: str(sp, "q"), status: str(sp, "status"), assignee: str(sp, "assignee"), loanType: str(sp, "loanType"),
      source: str(sp, "source"), from: dateKey(sp, "from"), to: dateKey(sp, "to"), page: num(sp, "page"),
      sort: str(sp, "sort") as "recent" | undefined,
    }),
    listActiveStaff(),
    listAllStaff(),
    leadSources(),
  ]);
  return (
    <>
      <PageHeader
        title="Leads"
        description={`${formatNumber(data.total)} leads match your filters`}
        actions={
          <>
            <Link href="/admin/leads/import" className={buttonVariants({ variant: "outline" })}><FileUp />Import CSV / Excel</Link>
            <AddLeadButton staff={activeStaff} />
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Name, phone, email or city" className="w-full sm:w-72" />
        <FilterSelect name="status" allLabel="All statuses" options={Object.entries(LEAD_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect name="assignee" allLabel="Anyone" options={[{ value: "unassigned", label: "Unassigned" }, ...allStaff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))]} />
        <FilterSelect name="loanType" allLabel="All loan types" options={Object.entries(LOAN_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect name="source" allLabel="All sources" options={sources.map((s) => ({ value: s, label: s }))} />
        <DateFilter name="from" label="From" />
        <DateFilter name="to" label="To" />
        <FilterSelect name="sort" allLabel="Newest first" options={[{ value: "oldest", label: "Oldest first" }, { value: "name", label: "Name A–Z" }, { value: "lastCalled", label: "Recently called" }]} className="min-w-36" />
      </div>
      <LeadsTable rows={data.rows} staff={activeStaff} />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
