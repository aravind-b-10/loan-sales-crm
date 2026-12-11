"use client";

import { useState } from "react";
import { CalendarClock, Check, Loader2, MoreHorizontal, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-button";
import { Field } from "@/components/shared/field";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { toIstDateTimeLocal } from "@/server/time";
import { cancelFollowUpAction, completeFollowUpAction, rescheduleFollowUpAction } from "../actions";
import { FOLLOW_UP_PRESETS, describeIstLocal, followUpBounds, followUpPreset } from "../presets";

export function RescheduleDialog({ open, onOpenChange, followUp }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  followUp: { id: string; dueAt: string; note: string | null; leadName: string };
}) {
  const { run, pending } = useAction();
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(followUp.dueAt);
    return d.getTime() > Date.now() ? toIstDateTimeLocal(d) : "";
  });
  const [note, setNote] = useState(followUp.note ?? "");
  const [error, setError] = useState<string | undefined>();
  const bounds = open ? followUpBounds() : { min: undefined, max: undefined };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule follow-up</DialogTitle>
          <DialogDescription>{followUp.leadName} — pick a new time (IST).</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!dueAt) { setError("Pick a date and time."); return; }
            void run(() => rescheduleFollowUpAction({ id: followUp.id, dueAt, note }), {
              onSuccess: () => onOpenChange(false),
              onError: (r) => setError(r.error),
            });
          }}
        >
          <div className="flex flex-wrap gap-2">
            {FOLLOW_UP_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  const v = followUpPreset(p.id);
                  if (!v) toast.error("It's already past 5 pm — pick another time.");
                  else { setDueAt(v); setError(undefined); }
                }}
                className={cn(
                  "h-9 rounded-full border px-3 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5",
                  dueAt && dueAt === followUpPreset(p.id) && "border-primary bg-primary/10 text-primary",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <Field label="Date & time" htmlFor="fu-due" error={error} hint={dueAt ? `${describeIstLocal(dueAt)} IST` : undefined} required>
            <Input id="fu-due" type="datetime-local" value={dueAt} min={bounds.min} max={bounds.max} onChange={(e) => { setDueAt(e.target.value); setError(undefined); }} className="h-10" />
          </Field>
          <Field label="Note" htmlFor="fu-note">
            <Input id="fu-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="What to discuss" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Done / reschedule / cancel controls for a pending follow-up. */
export function FollowUpActions({ followUp, compact = false }: {
  followUp: { id: string; dueAt: string; note: string | null; leadName: string };
  compact?: boolean;
}) {
  const { run, pending } = useAction();
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        size={compact ? "sm" : "default"}
        disabled={pending}
        onClick={() => run(() => completeFollowUpAction(followUp.id))}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Check />}Done
      </Button>
      <Button variant="outline" size={compact ? "sm" : "default"} onClick={() => setRescheduleOpen(true)}>
        <CalendarClock />Reschedule
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size={compact ? "icon-sm" : "icon"} aria-label="More actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onClick={() => setCancelOpen(true)}>
            <XCircle />Cancel follow-up
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {rescheduleOpen && <RescheduleDialog open={rescheduleOpen} onOpenChange={setRescheduleOpen} followUp={followUp} />}
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this follow-up?"
        description={`The reminder for ${followUp.leadName} will be removed. The lead itself stays as it is.`}
        confirmLabel="Cancel follow-up"
        onConfirm={async () => {
          const res = await run(() => cancelFollowUpAction(followUp.id));
          if (!res.ok) throw new Error(res.error);
        }}
      />
    </>
  );
}
