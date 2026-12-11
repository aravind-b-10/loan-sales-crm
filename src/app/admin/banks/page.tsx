import type { Metadata } from "next";
import { Landmark, Layers, Wallet } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { listBanksWithSchemes } from "@/server/services/banks";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { AddBankButton, AddSchemeButton, BanksBoard } from "@/features/banks/components/banks-board";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Banks & schemes" };

export default async function BanksPage() {
  const actor = await requireAdmin();
  const banks = await listBanksWithSchemes(actor);
  const schemes = banks.flatMap((b) => b.schemes);
  const activeSchemes = schemes.filter((s) => s.isActive && banks.find((b) => b.id === s.bankId)?.isActive).length;
  const openApps = schemes.reduce((n, s) => n + s.openApplications, 0);
  return (
    <>
      <PageHeader
        title="Banks & schemes"
        description="Partner banks and the loan products staff can offer. Deactivate instead of deleting to keep history."
        actions={<><AddSchemeButton banks={banks} /><AddBankButton /></>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Active banks" value={`${banks.filter((b) => b.isActive).length} / ${banks.length}`} icon={Landmark} />
        <StatCard label="Schemes open for applications" value={`${activeSchemes} / ${schemes.length}`} icon={Layers} tone="info" />
        <StatCard label="Open applications" value={formatNumber(openApps)} icon={Wallet} tone="success" hint="Documents pending → approved" />
      </div>
      <BanksBoard banks={banks} />
    </>
  );
}
