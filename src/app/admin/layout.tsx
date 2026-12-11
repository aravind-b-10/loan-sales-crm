import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { adminNavCounts } from "@/server/services/nav-counts";
import { AppShell } from "@/components/shell/app-shell";
import { adminNav } from "@/components/shell/nav-config";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/staff");
  const counts = await adminNavCounts();
  return (
    <AppShell sections={adminNav(counts)} user={user} subtitle="Admin console">
      {children}
    </AppShell>
  );
}
