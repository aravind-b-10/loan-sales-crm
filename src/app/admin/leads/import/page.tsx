import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { PageHeader } from "@/components/shared/page-header";
import { ImportWizard } from "@/features/leads/components/import-wizard";

export const metadata: Metadata = { title: "Import leads" };

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <Link href="/admin/leads" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Leads</Link>
      <PageHeader title="Bulk import leads" description="Upload a CSV or Excel file, review the validation, then import. Nothing is saved until you confirm." />
      <ImportWizard />
    </>
  );
}
