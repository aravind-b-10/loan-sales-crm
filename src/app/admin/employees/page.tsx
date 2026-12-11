import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth/session";
import { listEmployees } from "@/server/services/employees";
import { PageHeader } from "@/components/shared/page-header";
import { FilterSelect, SearchInput } from "@/components/shared/url-filters";
import { AddEmployeeButton, EmployeesTable } from "@/features/employees/components/employees-table";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage({ searchParams }: PageProps<"/admin/employees">) {
  const actor = await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const status = sp.status === "active" || sp.status === "inactive" ? sp.status : "all";
  const rows = await listEmployees(actor, { q, status });
  const active = rows.filter((r) => r.isActive && r.role === "STAFF").length;
  return (
    <>
      <PageHeader title="Employees & access" description={`${active} active sales staff · deactivated users lose access instantly`} actions={<AddEmployeeButton />} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput placeholder="Search name or email" className="sm:w-80" />
        <FilterSelect name="status" allLabel="All statuses" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Deactivated" }]} />
      </div>
      <EmployeesTable rows={rows} currentUserId={actor.id} />
    </>
  );
}
