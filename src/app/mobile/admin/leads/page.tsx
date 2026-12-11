import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { listLeads } from "@/server/services/leads";
import { listActiveStaff } from "@/server/services/employees";
import { MobilePage } from "@/components/mobile/mobile-page";
import { ChipFilter, MobilePager } from "@/components/mobile/mobile-filters";
import { SearchInput } from "@/components/shared/url-filters";
import { LeadsMobile } from "@/features/mobile/leads-mobile";
import { formatNumber } from "@/lib/format";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Leads" };

export default async function MobileLeads({ searchParams }: PageProps<"/mobile/admin/leads">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const [data, staff] = await Promise.all([
    listLeads(actor, { q: str(sp, "q"), status: str(sp, "status"), assignee: str(sp, "assignee"), page: num(sp, "page"), pageSize: 20 }),
    listActiveStaff(),
  ]);
  return (
    <MobilePage title="Leads" subtitle={`${formatNumber(data.total)} matching`} back="/mobile/admin">
      <SearchInput placeholder="Name, phone or city" className="mb-3 [&_input]:h-11 [&_input]:rounded-xl" />
      <ChipFilter
        name="status"
        className="mb-4"
        options={[
          { value: "", label: "All" }, { value: "NEW", label: "New" }, { value: "ASSIGNED", label: "Assigned" }, { value: "CONTACTED", label: "Contacted" },
          { value: "INTERESTED", label: "Interested" }, { value: "FOLLOW_UP", label: "Follow-up" }, { value: "NOT_INTERESTED", label: "Not interested" },
          { value: "CONVERTED", label: "Converted" }, { value: "CLOSED", label: "Closed" },
        ]}
      />
      <LeadsMobile rows={data.rows} staff={staff} />
      <MobilePager page={data.page} pageSize={data.pageSize} total={data.total} />
    </MobilePage>
  );
}
