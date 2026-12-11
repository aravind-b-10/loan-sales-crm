import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { FOLLOW_UP_BUCKETS, followUpCounts, listFollowUps, type FollowUpBucket } from "@/server/services/followups";
import { listActiveStaff } from "@/server/services/employees";
import { MobilePage } from "@/components/mobile/mobile-page";
import { ChipFilter, MobilePager } from "@/components/mobile/mobile-filters";
import { FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { FollowUpsMobile } from "@/features/mobile/followups-mobile";
import { num, str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Follow-ups" };

export default async function MobileFollowUps({ searchParams }: PageProps<"/mobile/admin/follow-ups">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const b = str(sp, "bucket");
  const bucket: FollowUpBucket = b && (FOLLOW_UP_BUCKETS as readonly string[]).includes(b) ? (b as FollowUpBucket) : "overdue";
  const filters = { staffId: str(sp, "staff"), q: str(sp, "q") };
  const [data, counts, staff] = await Promise.all([
    listFollowUps(actor, { ...filters, bucket, page: num(sp, "page"), pageSize: 20 }),
    followUpCounts(actor, filters),
    listActiveStaff(),
  ]);
  return (
    <MobilePage title="Follow-ups" subtitle={`${counts.overdue} overdue · ${counts.today} due today`} back="/mobile/admin">
      <SearchInput placeholder="Customer name or phone" className="mb-2 [&_input]:h-11 [&_input]:rounded-xl" />
      <FilterSelect name="staff" allLabel="All staff" options={staff.map((s) => ({ value: s.id, label: s.name }))} className="mb-3 [&_select]:h-11" />
      <ChipFilter
        name="bucket"
        className="mb-4"
        options={[
          { value: "overdue", label: "Overdue", count: counts.overdue }, { value: "today", label: "Today", count: counts.today },
          { value: "upcoming", label: "Upcoming", count: counts.upcoming }, { value: "done", label: "Done", count: counts.done },
        ]}
      />
      <FollowUpsMobile rows={data.rows} />
      <MobilePager page={data.page} pageSize={data.pageSize} total={data.total} />
    </MobilePage>
  );
}
