import { BarList } from "@/components/charts/bar-list";
import { AppStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatINRCompact, formatNumber } from "@/lib/format";
import { APP_STATUS_LABEL } from "@/lib/labels";
import { FileStack } from "lucide-react";

/** Applications per stage in pipeline order, with the stage's loan value. */
export function StagePipeline({ stages }: { stages: { status: string; count: number; amount: number }[] }) {
  const total = stages.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <EmptyState icon={FileStack} title="No applications yet" description="Applications appear here as leads convert." className="py-8" />;
  return (
    <div className="grid gap-4">
      <BarList
        items={stages.map((s) => ({
          key: s.status,
          name: APP_STATUS_LABEL[s.status] ?? s.status,
          label: <AppStatusBadge status={s.status} />,
          value: s.count,
          display: formatNumber(s.count),
          detail: s.count ? `${formatINRCompact(s.amount)} loan value` : undefined,
          muted: s.status === "CLOSED" || s.status === "REJECTED",
        }))}
      />
      <p className="text-xs text-muted-foreground">
        {formatNumber(total)} applications. Loan value = disbursed amount, else approved, else requested.
      </p>
    </div>
  );
}
