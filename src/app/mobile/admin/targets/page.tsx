import type { Metadata } from "next";
import { PhoneCall, Target } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { targetsOverview } from "@/server/services/targets";
import { MobilePage, MStat } from "@/components/mobile/mobile-page";
import { DateParam } from "@/components/shared/date-param";
import { formatDayKeyLong } from "@/components/charts/chart-colors";
import { TargetsMobile } from "@/features/mobile/targets-mobile";
import { formatNumber, pct } from "@/lib/format";
import { str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Targets" };

export default async function MobileTargets({ searchParams }: PageProps<"/mobile/admin/targets">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const o = await targetsOverview(actor, str(sp, "date"), 7);
  const label = o.date === o.today ? "today" : formatDayKeyLong(o.date);
  return (
    <MobilePage title="Targets" subtitle={`Performance · ${label}`} back="/mobile/admin">
      <DateParam name="date" label="Date" value={o.date} className="mb-4" />
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <MStat label="Team calls" value={`${formatNumber(o.totals.calls)}`} hint={`of ${formatNumber(o.totals.target)}`} icon={PhoneCall} />
        <MStat label="Achievement" value={`${pct(o.totals.calls, o.totals.target)}%`} hint={`${o.overridesCount} date override${o.overridesCount === 1 ? "" : "s"}`} icon={Target} tone="success" />
      </div>
      <TargetsMobile rows={o.rows} date={o.date} dateLabel={label} historyDays={o.historyDays} />
    </MobilePage>
  );
}
