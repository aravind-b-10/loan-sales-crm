import { cn } from "@/lib/utils";
import { APP_STATUS_LABEL, DOC_STATUS_LABEL, LEAD_STATUS_LABEL, OUTCOME_LABEL } from "@/lib/labels";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "violet";

const TONE: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground ring-foreground/10",
  primary: "bg-primary/12 text-primary ring-primary/20",
  success: "bg-success/14 text-emerald-700 ring-success/25 dark:text-emerald-300",
  warning: "bg-warning/18 text-amber-700 ring-warning/30 dark:text-amber-300",
  danger: "bg-destructive/12 text-destructive ring-destructive/20",
  info: "bg-info/14 text-sky-700 ring-info/25 dark:text-sky-300",
  violet: "bg-violet-500/12 text-violet-700 ring-violet-500/20 dark:text-violet-300",
};

const LEAD_TONE: Record<string, Tone> = {
  NEW: "neutral", ASSIGNED: "info", CONTACTED: "violet", INTERESTED: "success",
  NOT_INTERESTED: "danger", FOLLOW_UP: "warning", CONVERTED: "primary", CLOSED: "neutral",
};
const DOC_TONE: Record<string, Tone> = { PENDING: "neutral", UPLOADED: "warning", VERIFIED: "success", REJECTED: "danger" };
const APP_TONE: Record<string, Tone> = {
  DOCUMENTS_PENDING: "warning", SUBMITTED_TO_BANK: "info", UNDER_REVIEW: "violet", APPROVED: "success",
  REJECTED: "danger", DISBURSED: "primary", CLOSED: "neutral",
};
const OUTCOME_TONE: Record<string, Tone> = {
  CONNECTED: "success", NO_ANSWER: "neutral", BUSY: "warning", SWITCHED_OFF: "neutral", WRONG_NUMBER: "danger", CALLBACK: "info",
};

export function Pill({ tone = "neutral", className, children, dot = true }: { tone?: Tone; className?: string; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONE[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

export const LeadStatusBadge = ({ status }: { status: string }) => <Pill tone={LEAD_TONE[status]}>{LEAD_STATUS_LABEL[status] ?? status}</Pill>;
export const DocStatusBadge = ({ status }: { status: string }) => <Pill tone={DOC_TONE[status]}>{DOC_STATUS_LABEL[status] ?? status}</Pill>;
export const AppStatusBadge = ({ status }: { status: string }) => <Pill tone={APP_TONE[status]}>{APP_STATUS_LABEL[status] ?? status}</Pill>;
export const OutcomeBadge = ({ outcome }: { outcome: string }) => <Pill tone={OUTCOME_TONE[outcome]}>{OUTCOME_LABEL[outcome] ?? outcome}</Pill>;

export const APP_STATUS_TONE = APP_TONE;
export const LEAD_STATUS_TONE = LEAD_TONE;
