import Link from "next/link";
import { CalendarCheck, CalendarClock, ExternalLink, Phone, UserRound } from "lucide-react";
import type { FollowUpBucket, FollowUpRow } from "@/server/services/followups";
import { EmptyState } from "@/components/shared/empty-state";
import { LeadStatusBadge, Pill } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { formatDateTime, formatINRCompact, formatPhone, formatRelative } from "@/lib/format";
import { LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { FollowUpActions } from "./follow-up-actions";

const EMPTY: Record<FollowUpBucket, { title: string; description: string }> = {
  today: { title: "No more follow-ups today", description: "Follow-ups you schedule for later today will show up here." },
  overdue: { title: "Nothing overdue", description: "You're on top of every promised call-back." },
  upcoming: { title: "No upcoming follow-ups", description: "Schedule one from the calling screen when a customer asks to be called later." },
  done: { title: "No completed follow-ups yet", description: "Follow-ups you finish or cancel are kept here." },
};

/** Card list of follow-ups. `leadBasePath` decides where "Open lead" goes (staff calling screen or admin detail). */
export function FollowUpList({ rows, bucket, leadBasePath, showStaff = false, canAct = true }: {
  rows: FollowUpRow[];
  bucket: FollowUpBucket;
  leadBasePath: string;
  showStaff?: boolean;
  canAct?: boolean;
}) {
  if (rows.length === 0) {
    return <EmptyState icon={bucket === "done" ? CalendarCheck : CalendarClock} title={EMPTY[bucket].title} description={EMPTY[bucket].description} />;
  }
  const now = new Date();
  return (
    <ul className="grid gap-3">
      {rows.map((f) => {
        const pending = f.status === "PENDING";
        const overdue = pending && f.dueAt < now;
        return (
          <li
            key={f.id}
            className={cn(
              "flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs md:flex-row md:items-center",
              overdue && "border-destructive/40 bg-destructive/[0.03]",
            )}
          >
            <div className={cn(
              "flex w-full shrink-0 items-center gap-3 rounded-xl px-3 py-2 md:w-44 md:flex-col md:items-start md:gap-0.5",
              overdue ? "bg-destructive/10 text-destructive" : pending ? "bg-warning/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground",
            )}>
              <span className="text-sm font-semibold">{pending ? formatRelative(f.dueAt, now) : f.status === "DONE" ? "Done" : "Cancelled"}</span>
              <span className="text-xs opacity-90">{pending ? formatDateTime(f.dueAt) : `Due ${formatDateTime(f.dueAt)}`}</span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`${leadBasePath}/${f.lead.id}`} className="font-medium hover:text-primary hover:underline">{f.lead.name}</Link>
                <LeadStatusBadge status={f.lead.status} />
                {overdue && <Pill tone="danger" dot={false}>Overdue</Pill>}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatPhone(f.lead.phone)}{f.lead.city ? ` · ${f.lead.city}` : ""}
                {f.lead.loanType ? ` · ${LOAN_TYPE_LABEL[f.lead.loanType]}` : ""}{f.lead.loanAmount ? ` ${formatINRCompact(f.lead.loanAmount)}` : ""}
              </p>
              {f.note && <p className="mt-2 line-clamp-2 rounded-lg bg-muted/60 px-3 py-1.5 text-sm">{f.note}</p>}
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {showStaff && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{f.user.name}</span>}
                {!pending && f.completedAt && <span>{f.status === "DONE" ? "Completed" : "Cancelled"} {formatDateTime(f.completedAt)}</span>}
                <span>Scheduled {formatRelative(f.createdAt, now)}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <a href={`tel:+91${f.lead.phone}`} className={buttonVariants({ variant: pending ? "default" : "outline" })} aria-label={`Call ${f.lead.name}`}>
                <Phone />Call
              </a>
              <Link href={`${leadBasePath}/${f.lead.id}`} className={buttonVariants({ variant: "outline" })}><ExternalLink />Open lead</Link>
              {pending && canAct && (
                <FollowUpActions followUp={{ id: f.id, dueAt: f.dueAt.toISOString(), note: f.note, leadName: f.lead.name }} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
