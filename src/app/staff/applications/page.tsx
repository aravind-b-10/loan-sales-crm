import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/session";
import { applicationPipeline, listApplications, type ApplicationFilters } from "@/server/services/applications";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { DateFilter, SearchInput } from "@/components/shared/url-filters";
import { ApplicationsTable } from "@/features/applications/components/applications-table";
import { PipelineChips } from "@/features/applications/components/pipeline-chips";
import { formatNumber } from "@/lib/format";
import { dateKey, num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "My applications" };

export default async function StaffApplicationsPage({ searchParams }: PageProps<"/staff/applications">) {
  const actor = await requireStaff();
  const sp = await searchParams;
  const filters: ApplicationFilters = { q: str(sp, "q"), status: str(sp, "status"), from: dateKey(sp, "from"), to: dateKey(sp, "to"), page: num(sp, "page") };
  const [data, stages] = await Promise.all([listApplications(actor, filters), applicationPipeline(actor, filters)]);
  return (
    <>
      <PageHeader
        title="My applications"
        description={`${formatNumber(data.total)} application${data.total === 1 ? "" : "s"} · create new ones from an interested lead`}
      />
      <PipelineChips stages={stages} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Applicant, phone or application no." className="w-full sm:w-72" />
        <DateFilter name="from" label="From" />
        <DateFilter name="to" label="To" />
      </div>
      <ApplicationsTable rows={data.rows} basePath="/staff/applications" showOwner={false} />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
