"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight, Ban, CalendarClock, CalendarPlus, Loader2, Phone, PhoneCall, PhoneMissed, PhoneOff, PowerOff,
  Save, SkipForward, ThumbsDown, ThumbsUp, Timer, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LeadStatusBadge } from "@/components/shared/status-badge";
import { useAction } from "@/hooks/use-action";
import { formatDateTime, formatPhone, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { leadStatusPathForCall, type CallOutcome, type Disposition, type LeadStatus } from "@/server/workflow/lead";
import { FOLLOW_UP_PRESETS, describeIstLocal, followUpBounds, followUpPreset } from "@/features/followups/presets";
import { logCallAction, nextLeadAction } from "../actions";
import { addSkipped, clearSkipped, getSkipped } from "../skip-list";

const OUTCOMES: { value: CallOutcome; label: string; icon: React.ComponentType<{ className?: string }>; tone: string }[] = [
  { value: "CONNECTED", label: "Connected", icon: PhoneCall, tone: "text-emerald-600 dark:text-emerald-300" },
  { value: "NO_ANSWER", label: "No answer", icon: PhoneMissed, tone: "text-muted-foreground" },
  { value: "BUSY", label: "Busy", icon: PhoneOff, tone: "text-amber-600 dark:text-amber-300" },
  { value: "SWITCHED_OFF", label: "Switched off", icon: PowerOff, tone: "text-muted-foreground" },
  { value: "WRONG_NUMBER", label: "Wrong number", icon: Ban, tone: "text-destructive" },
  { value: "CALLBACK", label: "Call back", icon: CalendarClock, tone: "text-sky-600 dark:text-sky-300" },
];

const DISPOSITIONS: { value: Disposition; label: string; key: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "INTERESTED", label: "Interested", key: "I", icon: ThumbsUp },
  { value: "NOT_INTERESTED", label: "Not interested", key: "N", icon: ThumbsDown },
  { value: "FOLLOW_UP", label: "Follow-up", key: "F", icon: CalendarPlus },
];

export type CallPanelLead = {
  id: string;
  name: string;
  phone: string;
  altPhone: string | null;
  status: LeadStatus;
  pendingFollowUp: { dueAt: string; note: string | null } | null;
};

function isTypingTarget(t: EventTarget | null) {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
}

function fmtTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LogCallPanel({ lead, className }: { lead: CallPanelLead; className?: string }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [disposition, setDisposition] = useState<Disposition | null>(null);
  const [remarks, setRemarks] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = pending || navigating;

  useEffect(() => {
    if (callStartedAt === null) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - callStartedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [callStartedAt]);

  const needsDisposition = outcome === "CONNECTED" && (lead.status === "ASSIGNED" || lead.status === "CONTACTED");
  const needsFollowUp = outcome === "CALLBACK" || disposition === "FOLLOW_UP";
  const followUpAllowed = outcome !== null && outcome !== "WRONG_NUMBER";

  let preview: LeadStatus[] = [];
  if (outcome) {
    try {
      preview = leadStatusPathForCall(lead.status, {
        outcome,
        disposition: outcome === "CONNECTED" ? disposition : null,
        hasFollowUp: Boolean(followUpAt) || needsFollowUp,
      });
    } catch {
      preview = [];
    }
  }

  function pickOutcome(o: CallOutcome) {
    setOutcome(o);
    setError(null);
    if (o !== "CONNECTED") setDisposition(null);
    if (o === "WRONG_NUMBER") setFollowUpAt("");
  }

  function validate(): string | null {
    if (!outcome) return "Pick how the call went.";
    if (needsDisposition && !disposition) return "Pick how the customer responded.";
    if (needsFollowUp && !followUpAt) return outcome === "CALLBACK" ? "A callback needs a follow-up time." : "Set a follow-up time.";
    return null;
  }

  function save(goNext: boolean) {
    if (busy) return;
    const problem = validate();
    if (problem) {
      setError(problem);
      toast.error(problem);
      return;
    }
    setError(null);
    const durationSec = callStartedAt !== null && outcome === "CONNECTED" ? Math.min(4 * 3600, Math.floor((Date.now() - callStartedAt) / 1000)) : null;
    const exclude = goNext ? getSkipped() : [];
    void run(
      () => logCallAction({
        leadId: lead.id, outcome: outcome!, disposition: outcome === "CONNECTED" ? disposition : null,
        remarks, durationSec, followUpAt: followUpAllowed ? followUpAt || null : null, followUpNote: followUpNote || null,
      }, exclude),
      {
        refresh: !goNext,
        success: (d) => (goNext && d.next ? `Call saved · next: ${d.next.name}` : "Call saved"),
        onSuccess: (d) => {
          if (!goNext) return;
          setNavigating(true);
          if (d.next) {
            router.push(`/staff/leads/${d.next.id}`);
          } else {
            clearSkipped();
            toast.info("Your calling queue is empty — great work!");
            router.push("/staff");
          }
        },
        onError: (r) => setError(r.error),
      },
    );
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        save(true);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= OUTCOMES.length) {
        e.preventDefault();
        pickOutcome(OUTCOMES[n - 1]!.value);
        return;
      }
      if (outcome === "CONNECTED") {
        const d = DISPOSITIONS.find((x) => x.key === e.key.toUpperCase());
        if (d) {
          e.preventDefault();
          setDisposition(d.value);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (lead.status === "CLOSED" || lead.status === "NEW") {
    return (
      <section className={cn("rounded-2xl border bg-card p-5 shadow-xs", className)}>
        <h2 className="font-semibold">Log call</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {lead.status === "CLOSED" ? "This lead is closed — calls can no longer be logged." : "This lead is not assigned yet."}
        </p>
      </section>
    );
  }

  const bounds = followUpBounds();

  return (
    <section className={cn("overflow-hidden rounded-2xl border bg-card shadow-xs", className)} aria-label="Log call">
      <div className="grid gap-3 border-b bg-muted/30 p-4">
        <a
          href={`tel:+91${lead.phone}`}
          onClick={() => { if (callStartedAt === null) { setCallStartedAt(Date.now()); setElapsed(0); } }}
          className="flex h-14 items-center justify-center gap-3 rounded-xl bg-primary text-lg font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 active:translate-y-px"
        >
          <Phone className="size-5" />
          Call {formatPhone(lead.phone)}
        </a>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          {lead.altPhone ? (
            <a href={`tel:+91${lead.altPhone}`} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary">
              <Phone className="size-3.5" />Alt: {formatPhone(lead.altPhone)}
            </a>
          ) : <span className="text-muted-foreground">Tap to dial on your phone</span>}
          {callStartedAt !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/14 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
              <Timer className="size-3.5" />{fmtTimer(elapsed)}
              <button type="button" aria-label="Reset call timer" onClick={() => { setCallStartedAt(null); setElapsed(0); }} className="ml-0.5 rounded hover:text-foreground"><X className="size-3" /></button>
            </span>
          ) : null}
        </div>
        {lead.pendingFollowUp && (
          <p suppressHydrationWarning className="rounded-lg bg-warning/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            Follow-up {new Date(lead.pendingFollowUp.dueAt) < new Date() ? "was due" : "due"} {formatDateTime(lead.pendingFollowUp.dueAt)} ({formatRelative(lead.pendingFollowUp.dueAt)})
            {lead.pendingFollowUp.note ? ` — ${lead.pendingFollowUp.note}` : ""}. Logging this call completes it; set a new one if you need to call again.
          </p>
        )}
      </div>

      <div className="grid gap-5 p-4">
        <div>
          <p className="mb-2 text-sm font-medium">How did the call go?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
            {OUTCOMES.map((o, i) => {
              const active = outcome === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickOutcome(o.value)}
                  className={cn(
                    "relative flex min-h-14 items-center gap-2.5 rounded-xl border px-3 text-left text-sm font-medium transition-all hover:border-primary/40 hover:bg-primary/5",
                    active && "border-primary bg-primary/10 ring-2 ring-primary/25",
                  )}
                >
                  <o.icon className={cn("size-5 shrink-0", o.tone)} />
                  <span className="leading-tight">{o.label}</span>
                  <kbd className="absolute top-1.5 right-2 hidden text-[10px] font-normal text-muted-foreground sm:block">{i + 1}</kbd>
                </button>
              );
            })}
          </div>
        </div>

        {outcome === "CONNECTED" && (
          <div className="animate-in fade-in-0 slide-in-from-top-1">
            <p className="mb-2 text-sm font-medium">
              Customer response{needsDisposition ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground"> (optional)</span>}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DISPOSITIONS.map((d) => {
                const active = disposition === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDisposition(active && !needsDisposition ? null : d.value)}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border px-2 text-center text-xs font-medium transition-all hover:border-primary/40 hover:bg-primary/5 sm:text-sm",
                      active && "border-primary bg-primary/10 ring-2 ring-primary/25",
                    )}
                  >
                    <d.icon className="size-4" />
                    {d.label}
                    <kbd className="hidden text-[10px] font-normal text-muted-foreground sm:block">{d.key}</kbd>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {followUpAllowed && (
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">
                Follow-up{needsFollowUp ? <span className="text-destructive">*</span> : <span className="font-normal text-muted-foreground"> (optional)</span>}
              </p>
              {followUpAt && (
                <button type="button" onClick={() => setFollowUpAt("")} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>
              )}
            </div>
            <div className="mb-2 flex flex-wrap gap-2">
              {FOLLOW_UP_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    const v = followUpPreset(p.id);
                    if (!v) toast.error("It's already past 5 pm — pick another time.");
                    else setFollowUpAt(v);
                  }}
                  className={cn(
                    "h-10 rounded-full border px-3.5 text-sm transition-colors hover:border-primary/40 hover:bg-primary/5",
                    followUpAt && followUpAt === followUpPreset(p.id) && "border-primary bg-primary/10 text-primary",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <Input
              type="datetime-local"
              aria-label="Follow-up date and time (IST)"
              value={followUpAt}
              min={bounds.min}
              max={bounds.max}
              onChange={(e) => setFollowUpAt(e.target.value)}
              className="h-11"
            />
            {followUpAt && (
              <>
                <p className="mt-1.5 text-xs text-muted-foreground">Reminder on {describeIstLocal(followUpAt)} IST</p>
                <Input value={followUpNote} onChange={(e) => setFollowUpNote(e.target.value)} placeholder="Note for the follow-up (optional)" maxLength={500} className="mt-2" />
              </>
            )}
          </div>
        )}

        <div>
          <label htmlFor="call-remarks" className="mb-2 block text-sm font-medium">Remarks</label>
          <Textarea id="call-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3} maxLength={2000} placeholder="What did the customer say?" />
        </div>

        {outcome && (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Status: <LeadStatusBadge status={lead.status} />
            {preview.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5"><ArrowRight className="size-3" /><LeadStatusBadge status={s} /></span>
            ))}
            {preview.length === 0 && <span>(unchanged)</span>}
          </p>
        )}
        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
      </div>

      <div className="sticky bottom-0 flex gap-2 border-t bg-card/95 p-3 backdrop-blur">
        <Button variant="outline" size="lg" disabled={busy} onClick={() => save(false)}>
          <Save />Save
        </Button>
        <Button size="lg" className="flex-1" disabled={busy} onClick={() => save(true)}>
          {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          Save &amp; next
          <kbd className="ml-1 hidden rounded bg-primary-foreground/15 px-1.5 text-[10px] font-normal sm:inline">Ctrl ↵</kbd>
        </Button>
      </div>
    </section>
  );
}

/** Skips this lead for the rest of the session and opens the next one in the queue. */
export function SkipLeadButton({ leadId }: { leadId: string }) {
  const router = useRouter();
  const { run, pending } = useAction();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => {
        addSkipped(leadId);
        void run(() => nextLeadAction(getSkipped()), {
          refresh: false,
          onSuccess: (next) => {
            if (next) router.push(`/staff/leads/${next.id}`);
            else {
              clearSkipped();
              toast.info("No other leads waiting — back to today's overview.");
              router.push("/staff");
            }
          },
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <SkipForward />}Skip
    </Button>
  );
}

/** Opens the first lead in the queue and starts a fresh skip list. */
export function StartCallingButton({ href, disabled, label = "Start calling", className }: { href: string | null; disabled?: boolean; label?: string; className?: string }) {
  const router = useRouter();
  const [going, setGoing] = useState(false);
  return (
    <Button
      size="lg"
      disabled={disabled || !href || going}
      className={cn("h-12 px-6 text-base", className)}
      onClick={() => {
        if (!href) return;
        clearSkipped();
        setGoing(true);
        router.push(href);
      }}
    >
      {going ? <Loader2 className="animate-spin" /> : <PhoneCall />}
      {label}
    </Button>
  );
}
