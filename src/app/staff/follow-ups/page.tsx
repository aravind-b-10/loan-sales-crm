import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/session";
import { FOLLOW_UP_BUCKETS, followUpCounts, listFollowUps, type FollowUpBucket } from "@/server/services/followups";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput, TabFilter } from "@/components/shared/url-filters";
import { FollowUpList } from "@/features/followups/components/follow-up-list";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Follow-ups" };

const LABEL: Record<FollowUpBucket, string> = { today: "Today", overdue: "Overdue", upcoming: "Upcoming", done: "Done" };

export default async function StaffFollowUpsPage({ searchParams }: PageProps<"/staff/follow-ups">) {
  const actor = await requireStaff();
  const sp = await searchParams;
  const raw = str(sp, "bucket");
  const bucket = (FOLLOW_UP_BUCKETS as readonly string[]).includes(raw ?? "") ? (raw as FollowUpBucket) : "today";
  const q = str(sp, "q");
  const [data, counts] = await Promise.all([
    listFollowUps(actor, { bucket, q, page: num(sp, "page") }),
    followUpCounts(actor, { q }),
  ]);
  return (
    <>
      <PageHeader
        title="Follow-ups"
        description={counts.overdue > 0 ? `${counts.overdue} overdue — call these first. ${counts.today} more due later today.` : `${counts.today} due later today · ${counts.upcoming} upcoming`}
      />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <TabFilter name="bucket" options={FOLLOW_UP_BUCKETS.map((b) => ({ value: b, label: LABEL[b], count: counts[b] }))} />
        <SearchInput placeholder="Customer name, phone or city" className="w-full md:w-72" />
      </div>
      <FollowUpList rows={data.rows} bucket={bucket} leadBasePath="/staff/leads" />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} className="mt-4" />
    </>
  );
}
