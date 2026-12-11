import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { applicationPipeline, listApplications, type ApplicationFilters } from "@/server/services/applications";
import { bankAndSchemeOptions } from "@/server/services/banks";
import { listAllStaff } from "@/server/services/employees";
import { MobilePage } from "@/components/mobile/mobile-page";
import { ChipFilter, MobilePager } from "@/components/mobile/mobile-filters";
import { FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { ApplicationsListMobile } from "@/features/mobile/applications-mobile";
import { formatINRCompact, formatNumber } from "@/lib/format";
import { APP_STATUS_LABEL } from "@/lib/labels";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Applications" };

export default async function MobileApplications({ searchParams }: PageProps<"/mobile/admin/applications">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const filters: ApplicationFilters = {
    q: str(sp, "q"), status: str(sp, "status"), bank: str(sp, "bank"), staff: str(sp, "staff"), page: num(sp, "page"), pageSize: 20,
  };
  const [data, stages, options, staff] = await Promise.all([
    listApplications(actor, filters),
    applicationPipeline(actor, filters),
    bankAndSchemeOptions(),
    listAllStaff(),
  ]);
  const total = stages.reduce((n, s) => n + s.count, 0);
  const current = stages.find((s) => s.status === filters.status);
  return (
    <MobilePage
      title="Applications"
      subtitle={`${formatNumber(data.total)} matching${current ? ` · ${formatINRCompact(current.amount)}` : ""}`}
      back="/mobile/admin"
    >
      <SearchInput placeholder="Applicant, phone or application no." className="mb-3 [&_input]:h-11 [&_input]:rounded-xl" />
      <ChipFilter
        name="status"
        className="mb-3"
        options={[{ value: "", label: "All", count: total }, ...stages.map((s) => ({ value: s.status, label: APP_STATUS_LABEL[s.status] ?? s.status, count: s.count }))]}
      />
      <div className="mb-4 grid grid-cols-2 gap-2">
        <FilterSelect
          name="bank"
          allLabel="All banks"
          className="min-w-0 [&_select]:h-11 [&_select]:rounded-xl"
          options={options.banks.map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (inactive)` }))}
        />
        <FilterSelect
          name="staff"
          allLabel="All staff"
          className="min-w-0 [&_select]:h-11 [&_select]:rounded-xl"
          options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))}
        />
      </div>
      <ApplicationsListMobile rows={data.rows} />
      <MobilePager page={data.page} pageSize={data.pageSize} total={data.total} />
    </MobilePage>
  );
}
