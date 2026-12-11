import { ArrowDown, Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { Pill } from "@/components/shared/status-badge";
import { formatINR, formatINRCompact, formatNumber } from "@/lib/format";
import type { ReportQuery, ReportType } from "@/features/reports/schemas";
import { cn } from "@/lib/utils";

export function exportHref(type: ReportType, q: ReportQuery) {
  const sp = new URLSearchParams({ type, from: q.from, to: q.to });
  if (q.staffId) sp.set("staffId", q.staffId);
  return `/api/reports/export?${sp}`;
}

export function ExportLink({ type, q }: { type: ReportType; q: ReportQuery }) {
  return (
    <a href={exportHref(type, q)} download className={buttonVariants({ variant: "outline", size: "sm" })}>
      <Download />CSV
    </a>
  );
}

type Step = { key: string; label: string; definition: string; count: number; fromPrev: number | null; ofTotal: number };

/** Cohort funnel: bars share one baseline and shrink step by step; the % between steps is the conversion. */
export function Funnel({ steps }: { steps: Step[] }) {
  const top = Math.max(1, steps[0]?.count ?? 0);
  if ((steps[0]?.count ?? 0) === 0) {
    return <EmptyState title="No leads were assigned in this range" description="The funnel follows leads assigned in the selected dates. Widen the range or pick another employee." className="py-8" />;
  }
  return (
    <ol className="grid gap-1">
      {steps.map((s, i) => (
        <li key={s.key}>
          {s.fromPrev !== null && (
            <div className="flex items-center gap-2 py-1 pl-1 text-xs text-muted-foreground">
              <ArrowDown className="size-3.5" aria-hidden />
              <span><span className="font-medium text-foreground tabular-nums">{s.fromPrev}%</span> of {steps[i - 1]!.label.toLowerCase()}</span>
            </div>
          )}
          <div className="grid grid-cols-[minmax(8rem,11rem)_1fr_auto] items-center gap-3" title={s.definition}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{s.label}</p>
              <p className="truncate text-[0.7rem] text-muted-foreground">{s.definition}</p>
            </div>
            <div className="h-6 rounded-md bg-muted/60">
              <div
                className="h-full rounded-md"
                style={{ width: `${s.count ? Math.max(1, (s.count / top) * 100) : 0}%`, background: "var(--chart-1)" }}
              />
            </div>
            <div className="w-24 text-right">
              <p className="font-semibold tabular-nums">{formatNumber(s.count)}</p>
              <p className="text-[0.7rem] text-muted-foreground tabular-nums">{s.ofTotal}% of cohort</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

type ResultRow = {
  id: string; name: string; bank: string | null; loanTypeLabel: string | null;
  applications: number; approved: number; approvedAmount: number; rejected: number;
  disbursed: number; disbursedAmount: number; approvalRate: number | null;
};

export function ResultsTable({ rows, kind }: { rows: ResultRow[]; kind: "bank" | "scheme" }) {
  const withApps = rows.filter((r) => r.applications > 0);
  if (withApps.length === 0) {
    return <EmptyState title="No applications in this range" description="Bank and scheme results count applications created in the selected dates." className="m-5 py-8" />;
  }
  const sum = (k: "applications" | "approved" | "approvedAmount" | "rejected" | "disbursed" | "disbursedAmount") => rows.reduce((s, r) => s + r[k], 0);
  const totalApproved = sum("approved");
  const totalRejected = sum("rejected");
  const maxApps = Math.max(1, ...rows.map((r) => r.applications));
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">{kind === "bank" ? "Bank" : "Scheme"}</TableHead>
          <TableHead className="min-w-40">Applications</TableHead>
          <TableHead className="text-right">Approved</TableHead>
          <TableHead className="text-right">Approved amount</TableHead>
          <TableHead className="text-right">Rejected</TableHead>
          <TableHead className="text-right">Approval rate</TableHead>
          <TableHead className="pr-5 text-right">Disbursed amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} className={cn(r.applications === 0 && "text-muted-foreground")}>
            <TableCell className="pl-5">
              <p className="font-medium text-foreground">{r.name}</p>
              {kind === "scheme" && <p className="text-xs text-muted-foreground">{r.bank} · {r.loanTypeLabel}</p>}
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <span className="w-7 text-right tabular-nums">{r.applications}</span>
                <div className="h-2 flex-1 rounded-full bg-muted/70">
                  <div className="h-full rounded-full bg-chart-1" style={{ width: `${(r.applications / maxApps) * 100}%` }} />
                </div>
              </div>
            </TableCell>
            <TableCell className="text-right tabular-nums">{r.approved}</TableCell>
            <TableCell className="text-right tabular-nums" title={formatINR(r.approvedAmount)}>{formatINRCompact(r.approvedAmount)}</TableCell>
            <TableCell className="text-right tabular-nums">{r.rejected}</TableCell>
            <TableCell className="text-right">
              {r.approvalRate === null ? <span className="text-muted-foreground">—</span> : (
                <Pill tone={r.approvalRate >= 70 ? "success" : r.approvalRate >= 40 ? "warning" : "danger"} dot={false} className="tabular-nums">{r.approvalRate}%</Pill>
              )}
            </TableCell>
            <TableCell className="pr-5 text-right tabular-nums" title={formatINR(r.disbursedAmount)}>
              {formatINRCompact(r.disbursedAmount)}
              <span className="ml-1 text-xs text-muted-foreground">({r.disbursed})</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow className="hover:bg-transparent">
          <TableCell className="pl-5 font-medium">Total</TableCell>
          <TableCell className="tabular-nums font-medium"><span className="inline-block w-7 text-right">{sum("applications")}</span></TableCell>
          <TableCell className="text-right tabular-nums font-medium">{totalApproved}</TableCell>
          <TableCell className="text-right tabular-nums font-medium">{formatINRCompact(sum("approvedAmount"))}</TableCell>
          <TableCell className="text-right tabular-nums font-medium">{totalRejected}</TableCell>
          <TableCell className="text-right tabular-nums font-medium">{totalApproved + totalRejected ? `${Math.round((totalApproved / (totalApproved + totalRejected)) * 1000) / 10}%` : "—"}</TableCell>
          <TableCell className="pr-5 text-right tabular-nums font-medium">{formatINRCompact(sum("disbursedAmount"))}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
