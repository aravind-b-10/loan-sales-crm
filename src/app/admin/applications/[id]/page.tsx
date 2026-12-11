import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";
import { getApplication } from "@/server/services/applications";
import { NotFoundError } from "@/server/errors";
import { ApplicationView } from "@/features/applications/components/application-detail";

export const metadata: Metadata = { title: "Application" };

export default async function AdminApplicationPage({ params }: PageProps<"/admin/applications/[id]">) {
  const { id } = await params;
  const actor = await requireAdmin();
  let app;
  try {
    app = await getApplication(actor, id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  return <ApplicationView app={app} isAdmin backHref="/admin/applications" backLabel="Applications" leadHref={`/admin/leads/${app.lead.id}`} />;
}
