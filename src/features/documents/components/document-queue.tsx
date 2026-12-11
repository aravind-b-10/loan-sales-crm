"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, FileText, Inbox, UserRound } from "lucide-react";
import type { DocumentListRow, DocumentTab } from "@/server/services/documents";
import { EmptyState } from "@/components/shared/empty-state";
import { AppStatusBadge, DocStatusBadge } from "@/components/shared/status-badge";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { formatBytes } from "../upload-rules";
import { DocumentPreviewButton, RejectDocumentButton, VerifyDocumentButton } from "./review-controls";
import { DocumentDropzone, DocumentUploadButton } from "./upload-control";

const EMPTY: Record<DocumentTab, { title: string; description: string }> = {
  review: { title: "Nothing waiting for review", description: "New uploads appear here, oldest first." },
  pending: { title: "No pending uploads", description: "Every requested document has been uploaded." },
  rejected: { title: "No rejected documents", description: "Rejected documents that need a fresh upload show up here." },
  verified: { title: "No verified documents yet", description: "Documents appear here once an admin verifies them." },
};

export function DocumentQueue({ rows, tab, mode }: { rows: DocumentListRow[]; tab: DocumentTab; mode: "admin" | "staff" }) {
  if (rows.length === 0) {
    const e = EMPTY[tab];
    return <EmptyState icon={tab === "verified" ? CheckCircle2 : Inbox} title={e.title} description={e.description} />;
  }
  return (
    <ul className="grid gap-3">
      {rows.map((d) => <DocumentCard key={d.id} d={d} mode={mode} />)}
    </ul>
  );
}

function DocumentCard({ d, mode }: { d: DocumentListRow; mode: "admin" | "staff" }) {
  const admin = mode === "admin";
  const leadHref = admin ? `/admin/leads/${d.lead.id}` : `/staff/leads/${d.lead.id}`;
  const appBase = admin ? "/admin/applications" : "/staff/applications";
  const label = DOC_TYPE_LABEL[d.type] ?? d.type;
  const hasFile = !!d.storageKey;
  return (
    <li className={cn("rounded-2xl border bg-card p-4 shadow-xs transition-colors", d.status === "REJECTED" && "border-destructive/30")}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><FileText className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{label}</p>
              <DocStatusBadge status={d.status} />
            </div>
            <p className="mt-0.5 text-sm">
              <Link href={leadHref} className="font-medium hover:text-primary hover:underline">{d.lead.name}</Link>
              <span className="text-muted-foreground tabular-nums"> · {formatPhone(d.lead.phone)}{d.lead.city ? ` · ${d.lead.city}` : ""}</span>
            </p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {d.uploadedAt ? (
                <span title={formatDateTime(d.uploadedAt)}>Uploaded {formatRelative(d.uploadedAt)}{d.uploadedBy ? ` by ${d.uploadedBy.name}` : ""}</span>
              ) : (
                <span>Requested {formatRelative(d.createdAt)}</span>
              )}
              {d.fileName && hasFile && <span className="max-w-64 truncate">{d.fileName}{d.sizeBytes ? ` · ${formatBytes(d.sizeBytes)}` : ""}</span>}
              {d.status === "VERIFIED" && d.verifiedAt && (
                <span className="text-emerald-700 dark:text-emerald-300">Verified {formatRelative(d.verifiedAt)}{d.verifiedBy ? ` by ${d.verifiedBy.name}` : ""}</span>
              )}
              {admin && (
                <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{d.lead.assignedTo?.name ?? "Unassigned"}</span>
              )}
            </div>
            {d.lead.applications.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {d.lead.applications.map((a) => (
                  <Link
                    key={a.id}
                    href={`${appBase}/${a.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-muted/40 py-0.5 pr-1 pl-2 text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
                  >
                    <span className="font-medium">{a.applicationNo}</span>
                    <span className="text-muted-foreground">{a.schemeName}</span>
                    <AppStatusBadge status={a.status} />
                  </Link>
                ))}
              </div>
            )}
            {d.status === "REJECTED" && d.rejectionReason && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span><b className="font-semibold">Rejected:</b> {d.rejectionReason}</span>
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:max-w-sm lg:justify-end">
          {hasFile && <DocumentPreviewButton docId={d.id} docType={d.type} mimeType={d.mimeType} fileName={d.fileName} version={d.uploadedAt} />}
          {admin && d.status === "UPLOADED" && (
            <>
              <VerifyDocumentButton docId={d.id} />
              <RejectDocumentButton docId={d.id} docType={d.type} customer={d.lead.name} />
            </>
          )}
          {!admin && d.status === "UPLOADED" && <DocumentUploadButton docId={d.id} docType={d.type} label="Replace file" />}
          {admin && d.status === "REJECTED" && <DocumentUploadButton docId={d.id} docType={d.type} label="Upload new file" />}
        </div>
      </div>
      {!admin && (d.status === "PENDING" || d.status === "REJECTED") && (
        <DocumentDropzone
          docId={d.id}
          docType={d.type}
          className="mt-3"
          hint={d.status === "REJECTED" ? "Upload a corrected file · PDF, JPG or PNG up to 4 MB" : undefined}
        />
      )}
    </li>
  );
}
