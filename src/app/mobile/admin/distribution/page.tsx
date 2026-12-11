import type { Metadata } from "next";
import { AlertTriangle, Inbox, PhoneCall, Users } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { distributionOverview } from "@/server/services/distribution";
import { listLeads } from "@/server/services/leads";
import { MobilePage, MSection, MStat } from "@/components/mobile/mobile-page";
import { MobilePager } from "@/components/mobile/mobile-filters";
import { DistributionMobile } from "@/features/mobile/distribution-mobile";
import { LeadsMobile } from "@/features/mobile/leads-mobile";
import { formatNumber } from "@/lib/format";
import { num } from "@/lib/search-params";

export const metadata: Metadata = { title: "Distribution" };

export default async function MobileDistribution({ searchParams }: PageProps<"/mobile/admin/distribution">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const [ov, pool] = await Promise.all([distributionOverview(actor), listLeads(actor, { status: "NEW", page: num(sp, "page"), pageSize: 15, sort: "oldest" })]);
  const active = ov.staff.filter((s) => s.isActive);
  return (
    <MobilePage title="Distribution" subtitle="Assign & rebalance leads" back="/mobile/admin">
      {ov.inactiveHoldingLeads > 0 && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm"><AlertTriangle className="size-4 shrink-0 text-destructive" />{ov.inactiveHoldingLeads} open leads belong to deactivated staff.</div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <MStat label="Unassigned" value={formatNumber(ov.unassigned)} icon={Inbox} tone="warning" />
        <MStat label="Active staff" value={active.length} icon={Users} tone="info" />
        <MStat label="Not yet called" value={formatNumber(ov.staff.reduce((n, s) => n + s.unworked, 0))} icon={PhoneCall} tone="danger" />
        <MStat label="Assigned today" value={formatNumber(ov.staff.reduce((n, s) => n + s.assignedToday, 0))} icon={Users} tone="success" />
      </div>
      <MSection title="Staff workload">
        <DistributionMobile unassigned={ov.unassigned} staff={ov.staff} />
      </MSection>
      <MSection title={`Unassigned pool (${formatNumber(pool.total)})`}>
        <LeadsMobile rows={pool.rows} staff={active.map((s) => ({ id: s.id, name: s.name }))} />
        <MobilePager page={pool.page} pageSize={pool.pageSize} total={pool.total} />
      </MSection>
    </MobilePage>
  );
}
