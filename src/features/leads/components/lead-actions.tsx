"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { NativeSelect } from "@/components/shared/native-select";
import { useAction } from "@/hooks/use-action";
import { assignLeadsAction } from "@/features/distribution/actions";
import { closeLeadAction, deleteLeadAction } from "../actions";
import { LeadForm, type LeadFormValues } from "./lead-form";

export function EditLeadButton({ lead, isAdmin }: { lead: LeadFormValues; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><Pencil />Edit</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Edit lead</DialogTitle></DialogHeader>
          <LeadForm lead={lead} isAdmin={isAdmin} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AssignLeadControl({ leadId, currentId, staff }: { leadId: string; currentId: string | null; staff: { id: string; name: string }[] }) {
  const [to, setTo] = useState("");
  const { run, pending } = useAction();
  return (
    <div className="flex gap-2">
      <NativeSelect value={to} onChange={(e) => setTo(e.target.value)} className="flex-1" aria-label="Assign to">
        <option value="">{currentId ? "Reassign to…" : "Assign to…"}</option>
        {staff.filter((s) => s.id !== currentId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </NativeSelect>
      <Button disabled={!to || pending} onClick={() => run(() => assignLeadsAction([leadId], to), { success: "Lead assigned", onSuccess: () => setTo("") })}>
        <UserPlus />{currentId ? "Reassign" : "Assign"}
      </Button>
    </div>
  );
}

export function CloseLeadButton({ leadId }: { leadId: string }) {
  const [reason, setReason] = useState("");
  const { run } = useAction();
  return (
    <ConfirmButton
      trigger={<Button variant="outline" className="text-destructive"><Ban />Close lead</Button>}
      title="Close this lead?"
      description="Closed leads leave the calling queue and pending follow-ups are cancelled. This cannot be undone."
      confirmLabel="Close lead"
      onConfirm={async () => {
        const res = await run(() => closeLeadAction(leadId, reason));
        if (!res.ok) throw new Error(res.error);
      }}
    >
      <Textarea placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
    </ConfirmButton>
  );
}

export function DeleteLeadButton({ leadId }: { leadId: string }) {
  const { run } = useAction();
  const router = useRouter();
  return (
    <ConfirmButton
      trigger={<Button variant="ghost" size="icon" className="text-destructive" aria-label="Delete lead"><Trash2 /></Button>}
      title="Delete this lead permanently?"
      description="Only leads without any calls or applications can be deleted. This cannot be undone."
      confirmLabel="Delete"
      onConfirm={() => run(() => deleteLeadAction(leadId), { onSuccess: () => router.push("/admin/leads"), refresh: false })}
    />
  );
}
