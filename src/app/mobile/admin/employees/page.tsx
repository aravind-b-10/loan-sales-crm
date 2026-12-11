import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { listEmployees } from "@/server/services/employees";
import { MobilePage } from "@/components/mobile/mobile-page";
import { ChipFilter } from "@/components/mobile/mobile-filters";
import { SearchInput } from "@/components/shared/url-filters";
import { EmployeesMobile } from "@/features/mobile/employees-mobile";
import { str } from "@/lib/search-params";

export const metadata: Metadata = { title: "Employees" };

export default async function MobileEmployees({ searchParams }: PageProps<"/mobile/admin/employees">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const status = sp.status === "active" || sp.status === "inactive" ? sp.status : "all";
  const rows = await listEmployees(actor, { q: str(sp, "q"), status });
  return (
    <MobilePage title="Employees" subtitle={`${rows.filter((r) => r.isActive && r.role === "STAFF").length} active staff`} back="/mobile/admin">
      <SearchInput placeholder="Search name or email" className="mb-3 [&_input]:h-11 [&_input]:rounded-xl" />
      <ChipFilter name="status" className="mb-4" options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]} />
      <EmployeesMobile rows={rows} currentUserId={actor.id} />
    </MobilePage>
  );
}
