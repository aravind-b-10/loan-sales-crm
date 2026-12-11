import type { Metadata } from "next";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { documentCounts, listDocuments, type DocumentFilters, type DocumentTab } from "@/server/services/documents";
import { listAllStaff } from "@/server/services/employees";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { FilterSelect, SearchInput, TabFilter } from "@/components/shared/url-filters";
import { DocumentQueue } from "@/features/documents/components/document-queue";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Document queue" };

const TABS: DocumentTab[] = ["review", "rejected", "verified"];

export default async function AdminDocumentsPage({ searchParams }: PageProps<"/admin/documents">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const tabParam = str(sp, "tab") as DocumentTab | undefined;
  const tab: DocumentTab = tabParam && TABS.includes(tabParam) ? tabParam : "review";
  const filters: DocumentFilters = { tab, q: str(sp, "q"), staff: str(sp, "staff"), type: str(sp, "type"), page: num(sp, "page") };
  const [data, counts, staff] = await Promise.all([listDocuments(actor, filters), documentCounts(actor, filters), listAllStaff()]);
  return (
    <>
      <PageHeader title="Document verification queue" description="Review uploads oldest first. Verified documents unlock submission to the bank." />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Awaiting review" value={formatNumber(counts.review)} icon={Clock3} tone="warning" />
        <StatCard label="Rejected · waiting for re-upload" value={formatNumber(counts.rejected)} icon={XCircle} tone="danger" />
        <StatCard label="Verified" value={formatNumber(counts.verified)} icon={CheckCircle2} tone="success" hint={`${formatNumber(counts.pending)} still to be uploaded by staff`} />
      </div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TabFilter
          name="tab"
          options={[
            { value: "review", label: "Awaiting review", count: counts.review },
            { value: "rejected", label: "Rejected", count: counts.rejected },
            { value: "verified", label: "Verified recently", count: counts.verified },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Customer name or phone" className="w-full sm:w-60" />
          <FilterSelect name="staff" allLabel="All staff" options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} />
          <FilterSelect name="type" allLabel="All document types" options={Object.entries(DOC_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        </div>
      </div>
      <DocumentQueue rows={data.rows} tab={tab} mode="admin" />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
