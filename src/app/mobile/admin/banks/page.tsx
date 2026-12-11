import type { Metadata } from "next";
import { Landmark, Layers, Wallet } from "lucide-react";
import { requireAdmin } from "@/server/auth/session";
import { listBanksWithSchemes } from "@/server/services/banks";
import { MobilePage, MStat } from "@/components/mobile/mobile-page";
import { BanksMobile } from "@/features/mobile/banks-mobile";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Banks & schemes" };

export default async function MobileBanks() {
  const actor = await requireAdmin();
  const banks = await listBanksWithSchemes(actor);
  const schemes = banks.flatMap((b) => b.schemes);
  const activeSchemes = schemes.filter((s) => s.isActive && banks.find((b) => b.id === s.bankId)?.isActive).length;
  const openApps = schemes.reduce((n, s) => n + s.openApplications, 0);
  return (
    <MobilePage title="Banks & schemes" subtitle="Tap a bank or scheme to manage it" back="/mobile/admin">
      {banks.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-2.5">
          <MStat label="Active banks" value={`${banks.filter((b) => b.isActive).length} / ${banks.length}`} icon={Landmark} />
          <MStat label="Open schemes" value={`${activeSchemes} / ${schemes.length}`} icon={Layers} tone="info" />
          <div className="col-span-2">
            <MStat label="Open applications" value={formatNumber(openApps)} hint="Documents pending → approved" icon={Wallet} tone="success" />
          </div>
        </div>
      )}
      <BanksMobile banks={banks} />
    </MobilePage>
  );
}
