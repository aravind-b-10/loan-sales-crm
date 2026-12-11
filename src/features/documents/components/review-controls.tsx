"use client";

import { useState } from "react";
import { Check, Eye, ExternalLink, FileText, Loader2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { REJECTION_REASONS } from "../upload-rules";
import { rejectDocumentAction, verifyDocumentAction } from "../actions";

export function documentViewHref(docId: string, version?: Date | string | null) {
  const v = version ? new Date(version).getTime() : "";
  return `/api/documents/${docId}/view${v ? `?v=${v}` : ""}`;
}

export function VerifyDocumentButton({ docId, size = "sm", className }: { docId: string; size?: "sm" | "default" | "xs"; className?: string }) {
  const { run, pending } = useAction();
  return (
    <Button
      type="button"
      size={size}
      className={cn("bg-success text-white hover:bg-success/85 dark:text-emerald-950", className)}
      disabled={pending}
      onClick={() => run(() => verifyDocumentAction(docId))}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Check />}Verify
    </Button>
  );
}

export function RejectDocumentButton({ docId, docType, customer, size = "sm", className }: {
  docId: string;
  docType: string;
  customer?: string;
  size?: "sm" | "default" | "xs";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useAction();
  const submit = () =>
    run(() => rejectDocumentAction(docId, reason), {
      onSuccess: () => {
        setOpen(false);
        setReason("");
      },
    });
  return (
    <>
      <Button type="button" variant="destructive" size={size} className={className} onClick={() => setOpen(true)}><X />Reject</Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject {DOC_TYPE_LABEL[docType] ?? "document"}?</DialogTitle>
            <DialogDescription>
              {customer ? `${customer}'s` : "The"} assigned staff member will see this reason and be asked to upload a new file.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {REJECTION_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason((cur) => (cur.trim() ? (cur.includes(r) ? cur : `${cur.trim()}; ${r}`) : r))}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive",
                  reason.includes(r) && "border-destructive/40 bg-destructive/10 text-destructive",
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for rejection (required)"
            rows={3}
            maxLength={300}
            aria-label="Rejection reason"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button variant="destructive" disabled={pending || !reason.trim()} onClick={submit}>
              {pending && <Loader2 className="animate-spin" />}Reject document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Opens the stored file in a dialog (PDF in an iframe, images inline) with an "open in new tab" fallback. */
export function DocumentPreviewButton({ docId, docType, mimeType, fileName, version, size = "sm", variant = "outline", className, children }: {
  docId: string;
  docType: string;
  mimeType?: string | null;
  fileName?: string | null;
  version?: Date | string | null;
  size?: "sm" | "default" | "xs" | "icon-sm";
  variant?: "outline" | "ghost" | "secondary";
  className?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const href = documentViewHref(docId, version);
  const isImage = mimeType?.startsWith("image/");
  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={() => { setLoaded(false); setOpen(true); }} aria-label="Preview">
        {children ?? (<><Eye />Preview</>)}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[88dvh] flex-col gap-3 sm:max-w-4xl">
          <DialogHeader className="pr-8">
            <DialogTitle className="flex items-center gap-2"><FileText className="size-4 text-primary" />{DOC_TYPE_LABEL[docType] ?? docType}</DialogTitle>
            {fileName && <DialogDescription className="truncate">{fileName}</DialogDescription>}
          </DialogHeader>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border bg-muted/40">
            {!loaded && (
              <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
                <span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading preview…</span>
              </div>
            )}
            {open && (isImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL; next/image can't optimise it
              <img src={href} alt={DOC_TYPE_LABEL[docType] ?? "Document"} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} className="relative size-full object-contain" />
            ) : (
              <iframe src={href} title={DOC_TYPE_LABEL[docType] ?? "Document"} onLoad={() => setLoaded(true)} className="relative size-full bg-white" />
            ))}
          </div>
          <DialogFooter>
            <a href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}><ExternalLink />Open in new tab</a>
            <Button onClick={() => setOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
