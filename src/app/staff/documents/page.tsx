import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/session";
import { documentCounts, listDocuments, type DocumentFilters, type DocumentTab } from "@/server/services/documents";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { FilterSelect, SearchInput, TabFilter } from "@/components/shared/url-filters";
import { DocumentQueue } from "@/features/documents/components/document-queue";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Documents" };

const TABS: DocumentTab[] = ["pending", "rejected", "review", "verified"];

export default async function StaffDocumentsPage({ searchParams }: PageProps<"/staff/documents">) {
  const actor = await requireStaff();
  const sp = await searchParams;
  const tabParam = str(sp, "tab") as DocumentTab | undefined;
  const tab: DocumentTab = tabParam && TABS.includes(tabParam) ? tabParam : "pending";
  const filters: DocumentFilters = { tab, q: str(sp, "q"), type: str(sp, "type"), page: num(sp, "page") };
  const [data, counts] = await Promise.all([listDocuments(actor, filters), documentCounts(actor, filters)]);
  return (
    <>
      <PageHeader
        title="Documents"
        description={
          counts.rejected > 0
            ? `${counts.rejected} rejected document${counts.rejected === 1 ? " needs" : "s need"} a fresh upload — check the reasons below.`
            : "Collect and upload documents for your customers' applications. PDF, JPG or PNG up to 4 MB."
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabFilter
          name="tab"
          options={[
            { value: "pending", label: "Pending upload", count: counts.pending },
            { value: "rejected", label: "Rejected", count: counts.rejected },
            { value: "review", label: "Awaiting review", count: counts.review },
            { value: "verified", label: "Verified", count: counts.verified },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Customer name or phone" className="w-full sm:w-60" />
          <FilterSelect name="type" allLabel="All document types" options={Object.entries(DOC_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        </div>
      </div>
      <DocumentQueue rows={data.rows} tab={tab} mode="staff" />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
