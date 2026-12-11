"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Pencil, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BottomSheet, ConfirmSheet } from "@/components/mobile/bottom-sheet";
import { useAction } from "@/hooks/use-action";
import { closeLeadAction, deleteLeadAction } from "@/features/leads/actions";
import { LeadForm, type LeadFormValues } from "@/features/leads/components/lead-form";
import { AssignSheet } from "./leads-mobile";

export function LeadActionsMobile({ lead, staff, canAssign, canClose, canDelete = false }: { lead: LeadFormValues & { assignedToId: string | null }; staff: { id: string; name: string }[]; canAssign: boolean; canClose: boolean; canDelete?: boolean }) {
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const [close, setClose] = useState(false);
  const [reason, setReason] = useState("");
  const [del, setDel] = useState(false);
  const router = useRouter();
  const { run } = useAction();
  return (
    <>
      <div className={canDelete ? "grid grid-cols-4 gap-2" : "grid grid-cols-3 gap-2"}>
        <Button variant="outline" className="h-12 flex-col gap-0.5 rounded-xl text-xs" onClick={() => setEdit(true)}><Pencil />Edit</Button>
        <Button variant="outline" className="h-12 flex-col gap-0.5 rounded-xl text-xs" disabled={!canAssign} onClick={() => setAssign(true)}><UserPlus />{lead.assignedToId ? "Reassign" : "Assign"}</Button>
        <Button variant="outline" className="h-12 flex-col gap-0.5 rounded-xl text-xs text-destructive" disabled={!canClose} onClick={() => setClose(true)}><Ban />Close</Button>
        {canDelete && <Button variant="outline" className="h-12 flex-col gap-0.5 rounded-xl text-xs text-destructive" onClick={() => setDel(true)}><Trash2 />Delete</Button>}
      </div>
      <ConfirmSheet
        open={del}
        onOpenChange={setDel}
        title="Delete this lead permanently?"
        description="Only leads without any calls or applications can be deleted. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          const res = await run(() => deleteLeadAction(lead.id), { onSuccess: () => router.push("/mobile/admin/leads"), refresh: false });
          if (!res.ok) throw new Error(res.error);
        }}
      />
      <BottomSheet open={edit} onOpenChange={setEdit} title="Edit lead">
        <LeadForm compact lead={lead} onDone={() => setEdit(false)} />
      </BottomSheet>
      <AssignSheet open={assign} onOpenChange={setAssign} leadIds={[lead.id]} staff={staff.filter((s) => s.id !== lead.assignedToId)} />
      <ConfirmSheet
        open={close}
        onOpenChange={setClose}
        title="Close this lead?"
        description="It leaves the calling queue and pending follow-ups are cancelled."
        confirmLabel="Close lead"
        onConfirm={async () => {
          const res = await run(() => closeLeadAction(lead.id, reason));
          if (!res.ok) throw new Error(res.error);
        }}
      >
        <Textarea placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </ConfirmSheet>
    </>
  );
}
