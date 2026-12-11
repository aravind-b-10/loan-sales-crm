import { AppError } from "../errors";

export const LEAD_STATUSES = [
  "NEW", "ASSIGNED", "CONTACTED", "INTERESTED", "NOT_INTERESTED", "FOLLOW_UP", "CONVERTED", "CLOSED",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const CALL_OUTCOMES = ["CONNECTED", "NO_ANSWER", "BUSY", "SWITCHED_OFF", "WRONG_NUMBER", "CALLBACK"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export const DISPOSITIONS = ["INTERESTED", "NOT_INTERESTED", "FOLLOW_UP"] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

/** NEW > ASSIGNED > CONTACTED > INTERESTED / NOT_INTERESTED / FOLLOW_UP > CONVERTED / CLOSED */
export const LEAD_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: ["ASSIGNED", "CLOSED"],
  ASSIGNED: ["CONTACTED", "NEW", "CLOSED"],
  CONTACTED: ["INTERESTED", "NOT_INTERESTED", "FOLLOW_UP", "CLOSED"],
  INTERESTED: ["FOLLOW_UP", "NOT_INTERESTED", "CONVERTED", "CLOSED"],
  FOLLOW_UP: ["INTERESTED", "NOT_INTERESTED", "CONVERTED", "CLOSED"],
  NOT_INTERESTED: ["INTERESTED", "FOLLOW_UP", "CLOSED"],
  CONVERTED: ["CLOSED"],
  CLOSED: [],
};

export function canTransitionLead(from: LeadStatus, to: LeadStatus): boolean {
  return LEAD_TRANSITIONS[from].includes(to);
}

export function assertLeadTransition(from: LeadStatus, to: LeadStatus): void {
  if (!canTransitionLead(from, to)) {
    throw new AppError(`Lead cannot move from ${from.replace("_", " ")} to ${to.replace("_", " ")}.`);
  }
}

export type CallInput = { outcome: CallOutcome; disposition?: Disposition | null; hasFollowUp: boolean };

/**
 * Works out the status path a lead goes through when a call is logged.
 * Returns the ordered list of new statuses (empty when nothing changes).
 * Every hop is validated against LEAD_TRANSITIONS.
 */
export function leadStatusPathForCall(current: LeadStatus, call: CallInput): LeadStatus[] {
  if (current === "CLOSED") throw new AppError("This lead is closed — calls can no longer be logged.");
  if (current === "NEW") throw new AppError("Assign the lead before logging calls.");
  if (call.outcome === "CONNECTED" && !call.disposition && (current === "ASSIGNED" || current === "CONTACTED")) {
    throw new AppError("Pick how the customer responded (interested, not interested or follow-up).");
  }
  if (call.outcome === "CALLBACK" && !call.hasFollowUp) {
    throw new AppError("A callback needs a follow-up date and time.");
  }
  if (call.disposition === "FOLLOW_UP" && !call.hasFollowUp) {
    throw new AppError("Set a follow-up date and time.");
  }

  // Converted leads are in the application stage: calls are logged but status is unchanged.
  if (current === "CONVERTED") return [];

  const path: LeadStatus[] = [];
  let status: LeadStatus = current;
  if (status === "ASSIGNED") {
    path.push("CONTACTED");
    status = "CONTACTED";
  }

  let target: LeadStatus = status;
  if (call.outcome === "WRONG_NUMBER") target = "CLOSED";
  else if (call.outcome === "CALLBACK") target = "FOLLOW_UP";
  else if (call.outcome === "CONNECTED" && call.disposition) target = call.disposition;
  else if (call.disposition) target = call.disposition;
  else if (call.hasFollowUp) target = "FOLLOW_UP";

  if (target !== status) {
    assertLeadTransition(status, target);
    path.push(target);
  }
  return path;
}

/** Leads that can still be given to someone else without losing work. */
export const UNWORKED_LEAD_STATUSES: LeadStatus[] = ["NEW", "ASSIGNED"];
/** Leads that may be (re)assigned by an admin at all. */
export const ASSIGNABLE_LEAD_STATUSES: LeadStatus[] = [
  "NEW", "ASSIGNED", "CONTACTED", "INTERESTED", "NOT_INTERESTED", "FOLLOW_UP",
];
