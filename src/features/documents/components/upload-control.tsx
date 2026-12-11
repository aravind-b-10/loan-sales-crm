"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CloudUpload, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DOC_TYPE_LABEL } from "@/lib/labels";
import { precheckUpload, UPLOAD_ACCEPT } from "../upload-rules";

/** Uploads one file to /api/documents/[id]/upload and refreshes server data. */
function useDocumentUpload(docId: string, docType: string) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [, startTransition] = useTransition();

  async function upload(file: File) {
    const problem = precheckUpload(file);
    if (problem) {
      toast.error(problem);
      return false;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/documents/${docId}/upload`, { method: "POST", body });
      if (res.redirected && new URL(res.url).pathname === "/login") {
        window.location.href = res.url;
        return false;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Upload failed — please try again.");
        return false;
      }
      toast.success(`${DOC_TYPE_LABEL[docType] ?? "Document"} uploaded — sent for review`);
      startTransition(() => router.refresh());
      return true;
    } catch {
      toast.error("Network error — please retry.");
      return false;
    } finally {
      setUploading(false);
    }
  }
  return { upload, uploading };
}

export function DocumentUploadButton({ docId, docType, label = "Upload", variant = "outline", size = "sm", className }: {
  docId: string;
  docType: string;
  label?: string;
  variant?: "outline" | "default" | "secondary";
  size?: "sm" | "default" | "xs";
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { upload, uploading } = useDocumentUpload(docId, docType);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={UPLOAD_ACCEPT}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) await upload(f);
        }}
      />
      <Button type="button" variant={variant} size={size} className={className} disabled={uploading} onClick={() => input.current?.click()}>
        {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
        {uploading ? "Uploading…" : label}
      </Button>
    </>
  );
}

/** Drag-and-drop area with a file-picker fallback. */
export function DocumentDropzone({ docId, docType, className, hint }: { docId: string; docType: string; className?: string; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { upload, uploading } = useDocumentUpload(docId, docType);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Upload ${DOC_TYPE_LABEL[docType] ?? "document"}`}
      onClick={() => !uploading && input.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !uploading) {
          e.preventDefault();
          input.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !uploading) await upload(f);
      }}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm transition-colors outline-none hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50",
        over && "border-primary bg-primary/10",
        uploading && "pointer-events-none opacity-70",
        className,
      )}
    >
      <input
        ref={input}
        type="file"
        accept={UPLOAD_ACCEPT}
        className="hidden"
        onClick={(e) => e.stopPropagation()}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) await upload(f);
        }}
      />
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        {uploading ? <Loader2 className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{uploading ? "Uploading…" : over ? "Drop to upload" : "Drop a file or click to choose"}</span>
        <span className="block text-xs text-muted-foreground">{hint ?? "PDF, JPG or PNG · up to 4 MB"}</span>
      </span>
    </div>
  );
}
