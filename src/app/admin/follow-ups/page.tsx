import type { Metadata } from "next";
import { AlarmClock, BadgeCheck, CalendarCheck, CalendarClock, CalendarDays, ThumbsUp } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { FOLLOW_UP_BUCKETS, customerCounts, followUpCounts, listFollowUps, type FollowUpBucket } from "@/server/services/followups";
import { listLeads } from "@/server/services/leads";
import { listAllStaff } from "@/server/services/employees";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard } from "@/components/shared/stat-card";
import { FilterSelect, SearchInput, TabFilter } from "@/components/shared/url-filters";
import { FollowUpList } from "@/features/followups/components/follow-up-list";
import { LeadsTable } from "@/features/leads/components/leads-table";
import { formatNumber } from "@/lib/format";
import { num, str } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers & follow-ups" };

const LABEL: Record<FollowUpBucket, string> = { today: "Due today", overdue: "Overdue", upcoming: "Upcoming", done: "Done" };

export default async function AdminFollowUpsPage({ searchParams }: PageProps<"/admin/follow-ups">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const view = str(sp, "view") === "customers" ? "customers" : "followups";
  const raw = str(sp, "bucket");
  const bucket = (FOLLOW_UP_BUCKETS as readonly string[]).includes(raw ?? "") ? (raw as FollowUpBucket) : "overdue";
  const ctype = str(sp, "ctype") === "converted" ? "CONVERTED" : "INTERESTED";
  const q = str(sp, "q");
  const staffId = str(sp, "staff");

  const [counts, customers, staff] = await Promise.all([
    followUpCounts(actor, { staffId, q }),
    customerCounts(actor, { staffId }),
    listAllStaff(),
  ]);
  const [followUps, leads] = await Promise.all([
    view === "followups" ? listFollowUps(actor, { bucket, staffId, q, page: num(sp, "page") }) : null,
    view === "customers" ? listLeads(actor, { status: ctype, assignee: staffId, q, page: num(sp, "page"), sort: "lastCalled" }) : null,
  ]);

  const cards: { bucket: FollowUpBucket; icon: typeof AlarmClock; tone: "danger" | "warning" | "info" | "success" }[] = [
    { bucket: "overdue", icon: AlarmClock, tone: "danger" },
    { bucket: "today", icon: CalendarClock, tone: "warning" },
    { bucket: "upcoming", icon: CalendarDays, tone: "info" },
    { bucket: "done", icon: CalendarCheck, tone: "success" },
  ];

  return (
    <>
      <PageHeader title="Customers & follow-ups" description="Every promised call-back across the team, plus the customers in the pipeline." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {cards.map((c) => (
          <StatCard
            key={c.bucket}
            label={LABEL[c.bucket]}
            value={formatNumber(counts[c.bucket])}
            icon={c.icon}
            tone={c.bucket === "overdue" && counts.overdue === 0 ? "success" : c.tone}
            className={cn(c.bucket === "overdue" && counts.overdue > 0 && "border-destructive/40")}
          />
        ))}
        <StatCard label="Interested customers" value={formatNumber(customers.interested)} icon={ThumbsUp} tone="primary" />
        <StatCard label="Converted customers" value={formatNumber(customers.converted)} icon={BadgeCheck} tone="success" />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <TabFilter name="view" options={[{ value: "followups", label: "Follow-ups" }, { value: "customers", label: "Customers" }]} />
          {view === "followups" ? (
            <TabFilter name="bucket" options={(["overdue", "today", "upcoming", "done"] as const).map((b) => ({ value: b, label: LABEL[b], count: counts[b] }))} />
          ) : (
            <TabFilter name="ctype" options={[{ value: "interested", label: "Interested", count: customers.interested }, { value: "converted", label: "Converted", count: customers.converted }]} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect name="staff" allLabel="All staff" options={staff.map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (inactive)` }))} />
          <SearchInput placeholder="Customer name, phone or city" className="w-full sm:w-64" />
        </div>
      </div>

      {followUps && (
        <>
          <FollowUpList rows={followUps.rows} bucket={bucket} leadBasePath="/admin/leads" showStaff />
          <Pagination page={followUps.page} pageSize={followUps.pageSize} total={followUps.total} className="mt-4" />
        </>
      )}
      {leads && (
        <>
          <LeadsTable rows={leads.rows} staff={[]} selectable={false} />
          <Pagination page={leads.page} pageSize={leads.pageSize} total={leads.total} className="mt-4" />
        </>
      )}
    </>
  );
}
