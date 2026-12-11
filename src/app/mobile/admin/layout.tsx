import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { adminNavCounts } from "@/server/services/nav-counts";
import { MobileFrame } from "@/components/mobile/mobile-frame";
import { BottomNav } from "@/components/mobile/mobile-nav";

export const metadata: Metadata = { title: { default: "Mobile admin", template: "%s · Mobile admin" } };

export default async function MobileAdminLayout({ children }: LayoutProps<"/mobile/admin">) {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/staff");
  const counts = await adminNavCounts();
  return (
    <MobileFrame>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <BottomNav counts={counts} user={user} />
    </MobileFrame>
  );
}
