import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { documentCounts, listDocuments, type DocumentFilters, type DocumentTab } from "@/server/services/documents";
import { listAllStaff } from "@/server/services/employees";
import { MobilePage } from "@/components/mobile/mobile-page";
import { ChipFilter, MobilePager } from "@/components/mobile/mobile-filters";
import { FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { DocumentQueueMobile } from "@/features/mobile/documents-mobile";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Document queue" };

const TABS: DocumentTab[] = ["review", "pending", "rejected", "verified"];

export default async function MobileDocuments({ searchParams }: PageProps<"/mobile/admin/documents">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const tabParam = str(sp, "tab") as DocumentTab | undefined;
  const tab: DocumentTab = tabParam && TABS.includes(tabParam) ? tabParam : "review";
  const filters: DocumentFilters = { tab, q: str(sp, "q"), staff: str(sp, "staff"), type: str(sp, "type"), page: num(sp, "page"), pageSize: 20 };
  const [data, counts, staff] = await Promise.all([listDocuments(actor, filters), documentCounts(actor, filters), listAllStaff()]);
  return (
    <MobilePage title="Document queue" subtitle={`${formatNumber(counts.review)} awaiting review`} back="/mobile/admin">
      <ChipFilter
        name="tab"
        className="mb-3"
        options={[
          { value: "review", label: "Review", count: counts.review },
          { value: "pending", label: "Pending", count: counts.pending },
          { value: "rejected", label: "Rejected", count: counts.rejected },
          { value: "verified", label: "Verified", count: counts.verified },
        ]}
      />
      <SearchInput placeholder="Customer name or phone" className="mb-3 [&_input]:h-11 [&_input]:rounded-xl" />
      <div className="mb-4 grid grid-cols-2 gap-2">
        <FilterSelect
          name="staff"
          allLabel="All staff"
          className="min-w-0 [&_select]:h-11 [&_select]:rounded-xl"
          options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))}
        />
        <FilterSelect
          name="type"
          allLabel="All types"
          className="min-w-0 [&_select]:h-11 [&_select]:rounded-xl"
          options={Object.entries(DOC_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
        />
      </div>
      <DocumentQueueMobile rows={data.rows} tab={tab} />
      <MobilePager page={data.page} pageSize={data.pageSize} total={data.total} />
    </MobilePage>
  );
}
