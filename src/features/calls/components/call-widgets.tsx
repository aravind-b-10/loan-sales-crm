import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { LeadStatusBadge, OutcomeBadge, Pill, type Tone } from "@/components/shared/status-badge";
import { formatINRCompact, formatPhone, formatRelative, formatTime, pct } from "@/lib/format";
import { LOAN_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** SVG progress ring (theme coloured). */
export function ProgressRing({ value, max, size = 168, stroke = 14, className, children }: {
  value: number; max: number; size?: number; stroke?: number; className?: string; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, max > 0 ? value / max : 0);
  return (
    <div className={cn("relative grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p)}
          className={cn("transition-[stroke-dashoffset] duration-700", p >= 1 ? "stroke-success" : "stroke-primary")}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Thin "42 / 100 calls today" strip shown above the calling screen. */
export function CallProgressStrip({ calls, target, queue, actions }: { calls: number; target: number; queue: number; actions?: React.ReactNode }) {
  const p = pct(calls, target);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-card px-4 py-3 shadow-xs">
      <div className="flex min-w-48 flex-1 items-center gap-3">
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
          {calls} <span className="font-normal text-muted-foreground">/ {target} calls</span>
        </span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={calls} aria-valuemax={target} aria-label="Calls today">
          <div className={cn("h-full rounded-full transition-all", p >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${Math.min(100, p)}%` }} />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{p}%</span>
      </div>
      <span className="text-sm text-muted-foreground"><b className="text-foreground tabular-nums">{queue}</b> in queue</span>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export const QUEUE_REASON_TONE: Record<string, Tone> = {
  OVERDUE: "danger", DUE_NOW: "warning", FRESH: "info", RETRY: "violet", LATER_TODAY: "neutral",
};

type RowLead = {
  id: string; name: string; phone: string; city: string | null; status: string; loanType: string | null; loanAmount: number | null;
  lastCalledAt: Date | null; lastOutcome: string | null; callCount: number;
};

/** Responsive lead row (card on phones, columns on desktop) with a tap-to-call button. */
export function LeadCallRow({ lead, href, badge, meta }: { lead: RowLead; href: string; badge?: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
      <Link href={href} className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-medium">{lead.name}{badge}</p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">{formatPhone(lead.phone)}{lead.city ? ` · ${lead.city}` : ""}</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
          <LeadStatusBadge status={lead.status} />
          <span className="truncate">{lead.loanType ? LOAN_TYPE_LABEL[lead.loanType] : ""}{lead.loanAmount ? ` · ${formatINRCompact(lead.loanAmount)}` : ""}</span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {meta ?? (lead.lastOutcome ? (
            <><OutcomeBadge outcome={lead.lastOutcome} /><span>{formatRelative(lead.lastCalledAt)} · {lead.callCount} call{lead.callCount === 1 ? "" : "s"}</span></>
          ) : <span>Not called yet</span>)}
        </div>
      </Link>
      <a
        href={`tel:+91${lead.phone}`}
        aria-label={`Call ${lead.name}`}
        className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        <Phone className="size-4.5" />
      </a>
      <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
    </li>
  );
}

export function QueueReasonPill({ reason, label, dueAt }: { reason: string; label: string; dueAt: Date | null }) {
  return <Pill tone={QUEUE_REASON_TONE[reason]} className="font-normal">{label}{dueAt ? ` · ${formatTime(dueAt)}` : ""}</Pill>;
}
