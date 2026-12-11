import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/session";
import { getApplication } from "@/server/services/applications";
import { AppError, NotFoundError } from "@/server/errors";
import { ApplicationView } from "@/features/applications/components/application-detail";

export const metadata: Metadata = { title: "Application" };

export default async function StaffApplicationPage({ params }: PageProps<"/staff/applications/[id]">) {
  const { id } = await params;
  const actor = await requireStaff();
  let app;
  try {
    app = await getApplication(actor, id);
  } catch (e) {
    // Not found and not-yours both look the same to staff.
    if (e instanceof NotFoundError || (e instanceof AppError && e.code === "FORBIDDEN")) notFound();
    throw e;
  }
  return <ApplicationView app={app} isAdmin={false} backHref="/staff/applications" backLabel="My applications" leadHref={`/staff/leads/${app.lead.id}`} />;
}
