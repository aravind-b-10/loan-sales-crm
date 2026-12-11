"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, Clock3, FileText, FilePlus2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocStatusBadge } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatDateTime, formatRelative } from "@/lib/format";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { requestApplicationDocumentsAction } from "@/features/applications/actions";
import { formatBytes } from "../upload-rules";
import { DocumentPreviewButton, RejectDocumentButton, VerifyDocumentButton } from "./review-controls";
import { DocumentUploadButton } from "./upload-control";

/** Shape of a Document row as returned by getLead / getApplication (extra fields are ignored). */
export type ChecklistDoc = {
  id: string;
  type: string;
  status: string;
  storageKey: string | null;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  uploadedAt: Date | string | null;
  verifiedAt: Date | string | null;
  rejectionReason: string | null;
  uploadedBy: { name: string } | null;
  verifiedBy: { name: string } | null;
};

const ICON = {
  PENDING: { icon: CircleDashed, cls: "bg-muted text-muted-foreground" },
  UPLOADED: { icon: Clock3, cls: "bg-warning/18 text-amber-600 dark:text-amber-300" },
  VERIFIED: { icon: CheckCircle2, cls: "bg-success/15 text-emerald-600 dark:text-emerald-300" },
  REJECTED: { icon: XCircle, cls: "bg-destructive/12 text-destructive" },
} as const;

/**
 * Per-lead document checklist with upload / preview and, for admins, verify / reject.
 * Pass `requiredTypes` to show exactly a scheme's checklist (missing rows appear as "not requested").
 */
export function DocumentChecklist({
  documents, isAdmin = false, canUpload = true, requiredTypes, applicationId, title = "Documents", customer, className, emptyText,
}: {
  documents: ChecklistDoc[];
  isAdmin?: boolean;
  /** Whether the viewer may upload (admin, or the staff member the lead is assigned to). */
  canUpload?: boolean;
  requiredTypes?: string[];
  /** When given with requiredTypes, offers to create missing document requests. */
  applicationId?: string;
  title?: string;
  customer?: string;
  className?: string;
  emptyText?: string;
}) {
  const byType = new Map(documents.map((d) => [d.type, d]));
  const items: Array<{ type: string; doc: ChecklistDoc | null }> = requiredTypes
    ? requiredTypes.map((type) => ({ type, doc: byType.get(type) ?? null }))
    : documents.map((d) => ({ type: d.type, doc: d }));
  const verified = items.filter((i) => i.doc?.status === "VERIFIED").length;
  const missingRows = items.filter((i) => !i.doc).length;
  const pct = items.length ? Math.round((verified / items.length) * 100) : 0;

  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-xs", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-primary" />{title}</h2>
        {items.length > 0 && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">{verified}/{items.length} verified</span>
        )}
      </div>
      {items.length > 0 && (
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText ?? "Documents are requested when a loan application is created."}</p>
      ) : (
        <ul className="grid gap-2">
          {items.map(({ type, doc }) => (
            <ChecklistRow key={type} type={type} doc={doc} isAdmin={isAdmin} canUpload={canUpload} customer={customer} />
          ))}
        </ul>
      )}
      {missingRows > 0 && applicationId && canUpload && <RequestMissing applicationId={applicationId} count={missingRows} />}
    </section>
  );
}

function ChecklistRow({ type, doc, isAdmin, canUpload, customer }: { type: string; doc: ChecklistDoc | null; isAdmin: boolean; canUpload: boolean; customer?: string }) {
  const status = (doc?.status ?? "PENDING") as keyof typeof ICON;
  const { icon: Icon, cls } = ICON[status] ?? ICON.PENDING;
  const hasFile = !!doc?.storageKey;
  const label = DOC_TYPE_LABEL[type] ?? type;
  let meta: React.ReactNode;
  if (!doc) meta = "Not requested yet";
  else if (doc.status === "VERIFIED") meta = `Verified ${formatRelative(doc.verifiedAt)}${doc.verifiedBy ? ` by ${doc.verifiedBy.name}` : ""}`;
  else if (doc.status === "UPLOADED") meta = `Uploaded ${formatRelative(doc.uploadedAt)}${doc.uploadedBy ? ` by ${doc.uploadedBy.name}` : ""} · awaiting review`;
  else if (doc.status === "REJECTED") meta = `Uploaded ${formatDateTime(doc.uploadedAt)}`;
  else meta = "Not uploaded yet";

  return (
    <li className={cn("rounded-xl border p-3", doc?.status === "REJECTED" && "border-destructive/30 bg-destructive/5")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", cls)}><Icon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{label}{doc && <DocStatusBadge status={doc.status} />}</p>
          <p className="truncate text-xs text-muted-foreground">
            {meta}
            {doc?.fileName && hasFile ? ` · ${doc.fileName}${doc.sizeBytes ? ` (${formatBytes(doc.sizeBytes)})` : ""}` : ""}
          </p>
        </div>
        {doc && (
          <div className="flex flex-wrap items-center gap-1.5">
            {hasFile && <DocumentPreviewButton docId={doc.id} docType={type} mimeType={doc.mimeType} fileName={doc.fileName} version={doc.uploadedAt} />}
            {isAdmin && doc.status === "UPLOADED" && (
              <>
                <VerifyDocumentButton docId={doc.id} />
                <RejectDocumentButton docId={doc.id} docType={type} customer={customer} />
              </>
            )}
            {canUpload && doc.status !== "VERIFIED" && (
              <DocumentUploadButton
                docId={doc.id}
                docType={type}
                label={doc.status === "PENDING" ? "Upload" : doc.status === "REJECTED" ? "Re-upload" : "Replace"}
                variant={doc.status === "UPLOADED" ? "outline" : "default"}
              />
            )}
          </div>
        )}
      </div>
      {doc?.status === "REJECTED" && doc.rejectionReason && (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span><b className="font-semibold">Rejected:</b> {doc.rejectionReason}</span>
        </p>
      )}
    </li>
  );
}

function RequestMissing({ applicationId, count }: { applicationId: string; count: number }) {
  const { run, pending } = useAction();
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{count} required document{count === 1 ? " is" : "s are"} not on the checklist yet.</span>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => run(() => requestApplicationDocumentsAction(applicationId), { success: (d) => `${d.created} document request${d.created === 1 ? "" : "s"} added` })}
      >
        {pending ? <Loader2 className="animate-spin" /> : <FilePlus2 />}Add to checklist
      </Button>
    </div>
  );
}
