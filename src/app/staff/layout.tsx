import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { staffNavCounts } from "@/server/services/nav-counts";
import { AppShell } from "@/components/shell/app-shell";
import { staffNav } from "@/components/shell/nav-config";

export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const user = await requireUser();
  if (user.role !== "STAFF") redirect("/admin");
  const counts = await staffNavCounts(user.id);
  return (
    <AppShell sections={staffNav(counts)} user={user} subtitle="Sales workspace">
      {children}
    </AppShell>
  );
}
