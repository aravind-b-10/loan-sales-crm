"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useFrameContainer } from "./mobile-frame";

/**
 * Bottom sheet rendered inside the phone frame (never into <body>), with backdrop,
 * drag handle, Escape-to-close and focus moved into the sheet.
 */
export function BottomSheet({ open, onOpenChange, title, description, children, className }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const container = useFrameContainer();
  const [rendered, setRendered] = useState(open);
  // Mount immediately when opened (state adjusted during render, not in an effect).
  if (open && !rendered) setRendered(true);
  const panel = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (open || !rendered) return;
    const t = setTimeout(() => setRendered(false), 200); // let the exit animation finish
    return () => clearTimeout(t);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => panel.current?.focus(), 50);
    return () => { document.removeEventListener("keydown", onKey); clearTimeout(t); };
  }, [open, onOpenChange]);

  if (!rendered || !container) return null;
  return createPortal(
    <div className="absolute inset-0 z-50 flex flex-col justify-end">
      <div
        className={cn("absolute inset-0 bg-black/40 backdrop-blur-[2px] duration-200 fill-mode-forwards", open ? "animate-in fade-in-0" : "animate-out fade-out-0")}
        onClick={() => onOpenChange(false)}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[88%] flex-col rounded-t-[1.75rem] bg-popover text-popover-foreground shadow-2xl outline-none duration-200 ease-out fill-mode-forwards",
          open ? "animate-in slide-in-from-bottom" : "animate-out slide-out-to-bottom",
          className,
        )}
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}
      >
        <div
          className="flex cursor-grab touch-none justify-center pt-3 pb-1"
          onPointerDown={(e) => { startY.current = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (startY.current !== null) setDragY(Math.max(0, e.clientY - startY.current)); }}
          onPointerUp={() => { if (dragY > 90) onOpenChange(false); startY.current = null; setDragY(0); }}
        >
          <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
        </div>
        <div className="flex items-start justify-between gap-3 px-5 pt-1 pb-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            {description && <div className="mt-0.5 text-sm text-muted-foreground">{description}</div>}
          </div>
          <button type="button" onClick={() => onOpenChange(false)} className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-6">{children}</div>
      </div>
    </div>,
    container,
  );
}

/** Confirmation for destructive actions, as a bottom sheet inside the frame. */
export function ConfirmSheet({ open, onOpenChange, title, description, confirmLabel = "Confirm", destructive = true, onConfirm, children }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | unknown;
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <BottomSheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)} title={title} description={description}>
      {children && <div className="mb-4">{children}</div>}
      <div className="grid gap-2">
        <Button
          size="lg"
          variant={destructive ? "destructive" : "default"}
          disabled={busy}
          className={cn("w-full", destructive && "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive")}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
              onOpenChange(false);
            } catch {
              // error already surfaced via toast
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy && <Loader2 className="animate-spin" />}{confirmLabel}
        </Button>
        <Button size="lg" variant="outline" className="w-full" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
      </div>
    </BottomSheet>
  );
}

/** Button + confirmation sheet in one. */
export function ConfirmSheetButton({ trigger, ...props }: Omit<React.ComponentProps<typeof ConfirmSheet>, "open" | "onOpenChange"> & { trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger(() => setOpen(true))}
      <ConfirmSheet open={open} onOpenChange={setOpen} {...props} />
    </>
  );
}
