import Link from "next/link";
import { Wallet } from "lucide-react";
import type { ApplicationListRow } from "@/server/services/applications";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { AppStatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { LOAN_TYPE_LABEL } from "@/lib/labels";

export function ApplicationsTable({ rows, basePath, showOwner = true }: { rows: ApplicationListRow[]; basePath: string; showOwner?: boolean }) {
  if (rows.length === 0) {
    return <EmptyState icon={Wallet} title="No applications found" description="Adjust the filters, or create an application from an interested lead." />;
  }
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Application</TableHead>
            <TableHead>Applicant</TableHead>
            <TableHead>Scheme</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Status</TableHead>
            {showOwner && <TableHead>Owner</TableHead>}
            <TableHead>Updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <Link href={`${basePath}/${r.id}`} className="font-medium tabular-nums hover:text-primary hover:underline">{r.applicationNo}</Link>
                <p className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</p>
              </TableCell>
              <TableCell>
                <p className="font-medium">{r.lead.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{formatPhone(r.lead.phone)}{r.lead.city ? ` · ${r.lead.city}` : ""}</p>
              </TableCell>
              <TableCell>
                <p>{r.scheme.name}</p>
                <p className="text-xs text-muted-foreground">{r.bank.name} · {LOAN_TYPE_LABEL[r.scheme.loanType]}</p>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <p className="font-medium">{formatINRCompact(r.disbursedAmount ?? r.approvedAmount ?? r.requestedAmount)}</p>
                <p className="text-xs text-muted-foreground">
                  {r.disbursedAmount != null ? "disbursed" : r.approvedAmount != null ? "approved" : "requested"} · {r.tenureMonths} mo
                </p>
              </TableCell>
              <TableCell><AppStatusBadge status={r.status} /></TableCell>
              {showOwner && <TableCell>{r.owner.name}</TableCell>}
              <TableCell className="text-muted-foreground">{formatRelative(r.updatedAt)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
