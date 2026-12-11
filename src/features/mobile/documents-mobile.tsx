"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, Check, CheckCircle2, CircleDashed, Clock3, ExternalLink, Eye, FilePlus2, FileText, Inbox, Loader2, UserRound, X, XCircle,
} from "lucide-react";
import type { DocumentListRow, DocumentTab } from "@/server/services/documents";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BottomSheet, ConfirmSheetButton } from "@/components/mobile/bottom-sheet";
import { MEmpty } from "@/components/mobile/mobile-page";
import { AppStatusBadge, DocStatusBadge } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { requestApplicationDocumentsAction } from "@/features/applications/actions";
import { rejectDocumentAction, verifyDocumentAction } from "@/features/documents/actions";
import type { ChecklistDoc } from "@/features/documents/components/document-checklist";
import { documentViewHref } from "@/features/documents/components/review-controls";
import { DocumentUploadButton } from "@/features/documents/components/upload-control";
import { formatBytes, REJECTION_REASONS } from "@/features/documents/upload-rules";

const BTN = "h-11 flex-1 rounded-xl";

// ── Review controls (sheet-based, rendered inside the phone frame) ────────────

/** Opens the stored file (via the access-checked /api/documents/[id]/view redirect) in a bottom sheet. */
export function DocViewButton({ docId, docType, mimeType, fileName, version, className }: {
  docId: string;
  docType: string;
  mimeType?: string | null;
  fileName?: string | null;
  version?: Date | string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const href = documentViewHref(docId, version);
  const label = DOC_TYPE_LABEL[docType] ?? docType;
  return (
    <>
      <Button type="button" variant="outline" className={cn(BTN, className)} onClick={() => { setLoaded(false); setOpen(true); }}><Eye />View</Button>
      <BottomSheet open={open} onOpenChange={setOpen} title={label} description={fileName ?? undefined}>
        <div className="relative mb-3 h-[26rem] overflow-hidden rounded-xl border bg-muted/40">
          {!loaded && (
            <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
              <span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading preview…</span>
            </div>
          )}
          {open && (mimeType?.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL; next/image can't optimise it
            <img src={href} alt={label} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} className="relative size-full object-contain" />
          ) : (
            <iframe src={href} title={label} onLoad={() => setLoaded(true)} className="relative size-full bg-white" />
          ))}
        </div>
        <a href={href} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}><ExternalLink />Open in new tab</a>
      </BottomSheet>
    </>
  );
}

export function DocVerifyButton({ docId, docType, customer, className }: { docId: string; docType: string; customer?: string; className?: string }) {
  const { run } = useAction();
  return (
    <ConfirmSheetButton
      trigger={(open) => (
        <Button type="button" className={cn(BTN, "bg-success text-white hover:bg-success/85 dark:text-emerald-950", className)} onClick={open}><Check />Verify</Button>
      )}
      title={`Verify ${DOC_TYPE_LABEL[docType] ?? "document"}?`}
      description={`${customer ? `${customer}'s file` : "The file"} counts towards the scheme checklist once verified. Verified documents cannot be changed.`}
      confirmLabel="Verify document"
      destructive={false}
      onConfirm={async () => {
        const res = await run(() => verifyDocumentAction(docId));
        if (!res.ok) throw new Error(res.error);
      }}
    />
  );
}

export function DocRejectButton({ docId, docType, customer, className }: { docId: string; docType: string; customer?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useAction();
  return (
    <>
      <Button type="button" variant="destructive" className={cn(BTN, className)} onClick={() => setOpen(true)}><X />Reject</Button>
      <BottomSheet
        open={open}
        onOpenChange={(o) => !pending && setOpen(o)}
        title={`Reject ${DOC_TYPE_LABEL[docType] ?? "document"}?`}
        description={`${customer ? `${customer}'s` : "The"} assigned staff member will see this reason and be asked to upload a new file.`}
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {REJECTION_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason((cur) => (cur.trim() ? (cur.includes(r) ? cur : `${cur.trim()}; ${r}`) : r))}
              className={cn(
                "h-9 rounded-full border px-3 text-xs font-medium transition-colors",
                reason.includes(r) && "border-destructive/40 bg-destructive/10 text-destructive",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection (required)" rows={3} maxLength={300} aria-label="Rejection reason" className="mb-4" />
        <div className="grid gap-2">
          <Button
            size="lg"
            variant="destructive"
            className="w-full bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive"
            disabled={pending || !reason.trim()}
            onClick={() => run(() => rejectDocumentAction(docId, reason), { onSuccess: () => { setOpen(false); setReason(""); } })}
          >
            {pending && <Loader2 className="animate-spin" />}Reject document
          </Button>
          <Button size="lg" variant="outline" className="w-full" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        </div>
      </BottomSheet>
    </>
  );
}

/** View / verify / reject / upload buttons for one document, laid out for touch. */
function DocActions({ doc, type, customer, canUpload, uploadOn }: {
  doc: Pick<ChecklistDoc, "id" | "status" | "storageKey" | "mimeType" | "fileName" | "uploadedAt">;
  type: string;
  customer?: string;
  canUpload: boolean;
  /** Statuses for which an upload button is offered. */
  uploadOn: readonly string[];
}) {
  const hasFile = !!doc.storageKey;
  const review = doc.status === "UPLOADED";
  const upload = canUpload && uploadOn.includes(doc.status);
  if (!hasFile && !review && !upload) return null;
  return (
    <div className="mt-3 grid gap-2">
      {(hasFile || upload) && (
        <div className="flex gap-2">
          {hasFile && <DocViewButton docId={doc.id} docType={type} mimeType={doc.mimeType} fileName={doc.fileName} version={doc.uploadedAt} />}
          {upload && (
            <DocumentUploadButton
              docId={doc.id}
              docType={type}
              label={doc.status === "PENDING" ? "Upload" : doc.status === "REJECTED" ? "Re-upload" : "Replace"}
              variant={doc.status === "UPLOADED" ? "outline" : "default"}
              className={BTN}
            />
          )}
        </div>
      )}
      {review && (
        <div className="flex gap-2">
          <DocVerifyButton docId={doc.id} docType={type} customer={customer} />
          <DocRejectButton docId={doc.id} docType={type} customer={customer} />
        </div>
      )}
    </div>
  );
}

function RejectedNote({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <p className="mt-2 flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span><b className="font-semibold">Rejected:</b> {reason}</span>
    </p>
  );
}

// ── Checklist (lead detail & application detail) ─────────────────────────────

const ICON = {
  PENDING: { icon: CircleDashed, cls: "bg-muted text-muted-foreground" },
  UPLOADED: { icon: Clock3, cls: "bg-warning/18 text-amber-600 dark:text-amber-300" },
  VERIFIED: { icon: CheckCircle2, cls: "bg-success/15 text-emerald-600 dark:text-emerald-300" },
  REJECTED: { icon: XCircle, cls: "bg-destructive/12 text-destructive" },
} as const;

/**
 * Mobile counterpart of DocumentChecklist (admin): view / verify / reject / upload per document.
 * Pass `requiredTypes` to show exactly a scheme's checklist; with `applicationId`, offers to add missing requests.
 */
export function MobileDocumentChecklist({ documents, requiredTypes, applicationId, canUpload, customer, emptyText }: {
  documents: ChecklistDoc[];
  requiredTypes?: string[];
  applicationId?: string;
  canUpload: boolean;
  customer?: string;
  emptyText?: string;
}) {
  const byType = new Map(documents.map((d) => [d.type, d]));
  const items = requiredTypes
    ? requiredTypes.map((type) => ({ type, doc: byType.get(type) ?? null }))
    : documents.map((d) => ({ type: d.type, doc: d as ChecklistDoc | null }));
  const verified = items.filter((i) => i.doc?.status === "VERIFIED").length;
  const missingRows = items.filter((i) => !i.doc).length;
  const pct = items.length ? Math.round((verified / items.length) * 100) : 0;

  if (items.length === 0) {
    return <MEmpty icon={FileText} title="No documents yet" description={emptyText ?? "Documents are requested when a loan application is created."} />;
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-3 px-1">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">{verified}/{items.length} verified</span>
      </div>
      <ul className="grid gap-2">
        {items.map(({ type, doc }) => {
          const status = (doc?.status ?? "PENDING") as keyof typeof ICON;
          const { icon: Icon, cls } = ICON[status] ?? ICON.PENDING;
          let meta: string;
          if (!doc) meta = "Not requested yet";
          else if (doc.status === "VERIFIED") meta = `Verified ${formatRelative(doc.verifiedAt)}${doc.verifiedBy ? ` by ${doc.verifiedBy.name}` : ""}`;
          else if (doc.status === "UPLOADED") meta = `Uploaded ${formatRelative(doc.uploadedAt)}${doc.uploadedBy ? ` by ${doc.uploadedBy.name}` : ""} · awaiting review`;
          else if (doc.status === "REJECTED") meta = `Uploaded ${formatDateTime(doc.uploadedAt)}`;
          else meta = "Not uploaded yet";
          return (
            <li key={type} className={cn("rounded-2xl border bg-card p-3.5 shadow-xs", doc?.status === "REJECTED" && "border-destructive/30 bg-destructive/5")}>
              <div className="flex items-start gap-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", cls)}><Icon className="size-4.5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium">{DOC_TYPE_LABEL[type] ?? type}</p>
                    {doc && <DocStatusBadge status={doc.status} />}
                  </div>
                  <p className="text-xs text-muted-foreground">{meta}</p>
                  {doc?.fileName && doc.storageKey && (
                    <p className="truncate text-xs text-muted-foreground">{doc.fileName}{doc.sizeBytes ? ` (${formatBytes(doc.sizeBytes)})` : ""}</p>
                  )}
                </div>
              </div>
              {doc?.status === "REJECTED" && <RejectedNote reason={doc.rejectionReason} />}
              {doc && <DocActions doc={doc} type={type} customer={customer} canUpload={canUpload} uploadOn={["PENDING", "UPLOADED", "REJECTED"]} />}
            </li>
          );
        })}
      </ul>
      {missingRows > 0 && applicationId && canUpload && <RequestMissing applicationId={applicationId} count={missingRows} />}
    </div>
  );
}

function RequestMissing({ applicationId, count }: { applicationId: string; count: number }) {
  const { run, pending } = useAction();
  return (
    <div className="grid gap-2 rounded-2xl bg-muted/60 p-3 text-sm">
      <span className="text-muted-foreground">{count} required document{count === 1 ? " is" : "s are"} not on the checklist yet.</span>
      <Button
        variant="outline"
        className="h-11 rounded-xl"
        disabled={pending}
        onClick={() => run(() => requestApplicationDocumentsAction(applicationId), { success: (d) => `${d.created} document request${d.created === 1 ? "" : "s"} added` })}
      >
        {pending ? <Loader2 className="animate-spin" /> : <FilePlus2 />}Add to checklist
      </Button>
    </div>
  );
}

// ── Verification queue ───────────────────────────────────────────────────────

const EMPTY: Record<DocumentTab, { title: string; description: string }> = {
  review: { title: "Nothing waiting for review", description: "New uploads appear here, oldest first." },
  pending: { title: "No pending uploads", description: "Every requested document has been uploaded." },
  rejected: { title: "No rejected documents", description: "Rejected documents that need a fresh upload show up here." },
  verified: { title: "No verified documents yet", description: "Documents appear here once an admin verifies them." },
};

export function DocumentQueueMobile({ rows, tab }: { rows: DocumentListRow[]; tab: DocumentTab }) {
  if (rows.length === 0) {
    const e = EMPTY[tab];
    return <MEmpty icon={tab === "verified" ? CheckCircle2 : Inbox} title={e.title} description={e.description} />;
  }
  return (
    <ul className="grid grid-cols-1 gap-2.5">
      {rows.map((d) => (
        <li key={d.id} className={cn("rounded-2xl border bg-card p-3.5 shadow-xs", d.status === "REJECTED" && "border-destructive/30")}>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><FileText className="size-5" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-semibold">{DOC_TYPE_LABEL[d.type] ?? d.type}</p>
                <DocStatusBadge status={d.status} />
              </div>
              <Link href={`/mobile/admin/leads/${d.lead.id}`} className="block truncate text-sm">
                <span className="font-medium text-primary">{d.lead.name}</span>
                <span className="text-muted-foreground tabular-nums"> · {formatPhone(d.lead.phone)}{d.lead.city ? ` · ${d.lead.city}` : ""}</span>
              </Link>
              <div className="mt-1 grid gap-0.5 text-xs text-muted-foreground">
                <span>{d.uploadedAt ? `Uploaded ${formatRelative(d.uploadedAt)}${d.uploadedBy ? ` by ${d.uploadedBy.name}` : ""}` : `Requested ${formatRelative(d.createdAt)}`}</span>
                {d.fileName && d.storageKey && <span className="truncate">{d.fileName}{d.sizeBytes ? ` · ${formatBytes(d.sizeBytes)}` : ""}</span>}
                {d.status === "VERIFIED" && d.verifiedAt && (
                  <span className="text-emerald-700 dark:text-emerald-300">Verified {formatRelative(d.verifiedAt)}{d.verifiedBy ? ` by ${d.verifiedBy.name}` : ""}</span>
                )}
                <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{d.lead.assignedTo?.name ?? "Unassigned"}</span>
              </div>
            </div>
          </div>
          {d.lead.applications.length > 0 && (
            <div className="mt-2.5 grid gap-1.5">
              {d.lead.applications.map((a) => (
                <Link key={a.id} href={`/mobile/admin/applications/${a.id}`} className="flex h-10 items-center gap-2 rounded-xl border bg-muted/40 px-3 text-xs">
                  <span className="font-medium tabular-nums">{a.applicationNo}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{a.schemeName}</span>
                  <AppStatusBadge status={a.status} />
                </Link>
              ))}
            </div>
          )}
          {d.status === "REJECTED" && <RejectedNote reason={d.rejectionReason} />}
          <DocActions doc={d} type={d.type} customer={d.lead.name} canUpload uploadOn={["PENDING", "REJECTED"]} />
        </li>
      ))}
    </ul>
  );
}
