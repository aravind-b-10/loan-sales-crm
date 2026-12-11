import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { AppStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime, formatINRCompact, formatRelative } from "@/lib/format";

type Item = {
  id: string; from: string | null; to: string; at: string; by: string; note: string | null;
  applicationId: string; applicationNo: string; leadName: string; bank: string; amount: number;
};

export function RecentActivity({ items }: { items: Item[] }) {
  if (items.length === 0) return <EmptyState icon={History} title="No status changes yet" description="Application status changes will show up here." className="py-8" />;
  return (
    <ol className="relative grid gap-0">
      {items.map((it, i) => (
        <li key={it.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute top-3 bottom-0 left-[5px] w-px bg-border" aria-hidden />}
          <span className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-card bg-primary ring-1 ring-primary/30" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link href={`/admin/applications/${it.applicationId}`} className="font-medium hover:underline">{it.leadName}</Link>
              <span className="font-mono text-xs text-muted-foreground">{it.applicationNo}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {it.from && <><AppStatusBadge status={it.from} /><ArrowRight className="size-3.5 text-muted-foreground" aria-label="to" /></>}
              <AppStatusBadge status={it.to} />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              <span title={formatDateTime(it.at)}>{formatRelative(it.at)}</span> · {it.by} · {it.bank} · {formatINRCompact(it.amount)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
