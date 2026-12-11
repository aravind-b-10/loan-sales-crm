import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { applicationPipeline, listApplications, type ApplicationFilters } from "@/server/services/applications";
import { bankAndSchemeOptions } from "@/server/services/banks";
import { listAllStaff } from "@/server/services/employees";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { DateFilter, FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { ApplicationsTable } from "@/features/applications/components/applications-table";
import { PipelineChips } from "@/features/applications/components/pipeline-chips";
import { formatNumber } from "@/lib/format";
import { dateKey, num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Applications" };

export default async function AdminApplicationsPage({ searchParams }: PageProps<"/admin/applications">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const filters: ApplicationFilters = {
    q: str(sp, "q"), status: str(sp, "status"), bank: str(sp, "bank"), scheme: str(sp, "scheme"), staff: str(sp, "staff"),
    from: dateKey(sp, "from"), to: dateKey(sp, "to"), page: num(sp, "page"),
  };
  const [data, stages, options, staff] = await Promise.all([
    listApplications(actor, filters),
    applicationPipeline(actor, filters),
    bankAndSchemeOptions(),
    listAllStaff(),
  ]);
  const bank = filters.bank;
  const schemeOptions = options.schemes.filter((s) => !bank || s.bankId === bank);
  return (
    <>
      <PageHeader title="Loan applications" description={`${formatNumber(data.total)} applications match your filters · click a stage to filter`} />
      <PipelineChips stages={stages} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Applicant, phone or application no." className="w-full sm:w-72" />
        <FilterSelect name="bank" allLabel="All banks" options={options.banks.map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (inactive)` }))} />
        <FilterSelect name="scheme" allLabel="All schemes" options={schemeOptions.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} />
        <FilterSelect name="staff" allLabel="All staff" options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} />
        <DateFilter name="from" label="From" />
        <DateFilter name="to" label="To" />
      </div>
      <ApplicationsTable rows={data.rows} basePath="/admin/applications" />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
