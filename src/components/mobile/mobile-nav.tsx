"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, CalendarClock, ClipboardCheck, FileStack, Grid2x2, Home, Landmark, LogOut, Monitor,
  Shuffle, Target, Users, UserSquare2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/features/auth/actions";
import { ThemePanel } from "@/components/shared/theme-switcher";
import { initials } from "@/lib/format";
import { BottomSheet } from "./bottom-sheet";

const BASE = "/mobile/admin";
const TABS = [
  { href: BASE, label: "Home", icon: Home, exact: true },
  { href: `${BASE}/leads`, label: "Leads", icon: UserSquare2 },
  { href: `${BASE}/distribution`, label: "Assign", icon: Shuffle },
  { href: `${BASE}/applications`, label: "Loans", icon: FileStack },
];
const MORE = [
  { href: `${BASE}/follow-ups`, label: "Follow-ups", icon: CalendarClock, badgeKey: "overdueFollowUps" as const },
  { href: `${BASE}/documents`, label: "Doc queue", icon: ClipboardCheck, badgeKey: "docsToReview" as const },
  { href: `${BASE}/banks`, label: "Banks & schemes", icon: Landmark },
  { href: `${BASE}/employees`, label: "Employees", icon: Users },
  { href: `${BASE}/targets`, label: "Targets", icon: Target },
  { href: `${BASE}/reports`, label: "Reports", icon: BarChart3 },
];

export type MobileCounts = { docsToReview: number; overdueFollowUps: number; unassignedLeads: number };

export function BottomNav({ counts, user }: { counts: MobileCounts; user: { name: string; email: string } }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const moreActive = MORE.some((m) => pathname.startsWith(m.href));
  const moreBadge = counts.docsToReview + counts.overdueFollowUps;
  return (
    <>
      <nav className="relative z-30 grid shrink-0 grid-cols-5 border-t bg-background/95 pb-safe backdrop-blur-xl" aria-label="Main">
        {TABS.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          const badge = t.label === "Assign" ? counts.unassignedLeads : 0;
          return (
            <Link key={t.href} href={t.href} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground transition-colors", active && "text-primary")}>
              <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active && "bg-primary/12")}>
                <t.icon className="size-5" />
              </span>
              {t.label}
              {badge > 0 && <span className="absolute top-1.5 left-1/2 ml-2 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold text-primary-foreground">{badge > 99 ? "99+" : badge}</span>}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMore(true)} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground", moreActive && "text-primary")}>
          <span className={cn("grid h-8 w-14 place-items-center rounded-full", moreActive && "bg-primary/12")}><Grid2x2 className="size-5" /></span>
          More
          {moreBadge > 0 && <span className="absolute top-1.5 left-1/2 ml-2 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[0.6rem] font-semibold text-white">{moreBadge > 99 ? "99+" : moreBadge}</span>}
        </button>
      </nav>

      <BottomSheet open={more} onOpenChange={setMore} title="More">
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
          <span className="grid size-11 place-items-center rounded-full bg-brand text-sm font-semibold text-white">{initials(user.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MORE.map((m) => {
            const badge = m.badgeKey ? counts[m.badgeKey] : 0;
            return (
              <Link key={m.href} href={m.href} onClick={() => setMore(false)} className={cn("relative flex flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center text-xs font-medium active:scale-[0.98]", pathname.startsWith(m.href) && "border-primary/50 bg-primary/5 text-primary")}>
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><m.icon className="size-5" /></span>
                {m.label}
                {badge > 0 && <span className="absolute top-2 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-white">{badge > 99 ? "99+" : badge}</span>}
              </Link>
            );
          })}
        </div>
        <ThemePanel className="mt-6" />
        <div className="mt-6 grid gap-2">
          <Link href="/admin" className="flex h-12 items-center gap-3 rounded-xl border px-4 text-sm font-medium"><Monitor className="size-4" />Open desktop portal</Link>
          <form action={logoutAction}>
            <input type="hidden" name="to" value="mobile" />
            <button type="submit" className="flex h-12 w-full items-center gap-3 rounded-xl border border-destructive/30 px-4 text-sm font-medium text-destructive"><LogOut className="size-4" />Sign out</button>
          </form>
        </div>
      </BottomSheet>
    </>
  );
}
