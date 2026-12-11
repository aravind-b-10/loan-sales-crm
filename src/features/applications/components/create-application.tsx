import "server-only";
import { listActiveSchemes } from "@/server/services/banks";
import { CreateApplicationDialog } from "./create-application-dialog";

const ELIGIBLE = new Set(["INTERESTED", "FOLLOW_UP", "CONVERTED"]);

/** Whether a "new application" action should be offered for this lead (the service re-checks on create). */
export function canOfferApplication(lead: { status: string; assignedToId: string | null }) {
  return ELIGIBLE.has(lead.status) && !!lead.assignedToId;
}

/**
 * Server component: renders the "New application" button + dialog for an eligible lead
 * (interested / follow-up / already converted, and assigned). Renders nothing otherwise.
 */
export async function CreateApplicationButton({ lead, basePath, size }: {
  lead: { id: string; name: string; status: string; loanType: string | null; loanAmount: number | null; assignedToId: string | null };
  /** Where application detail pages live: "/admin/applications" or "/staff/applications". */
  basePath: string;
  size?: "sm" | "default";
}) {
  if (!canOfferApplication(lead)) return null;
  const schemes = await listActiveSchemes();
  return (
    <CreateApplicationDialog
      lead={{ id: lead.id, name: lead.name, loanType: lead.loanType, loanAmount: lead.loanAmount }}
      schemes={schemes}
      basePath={basePath}
      size={size}
    />
  );
}
