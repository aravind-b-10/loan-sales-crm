"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BadgeIndianRupee, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ThemeSwitcher } from "@/components/shared/theme-switcher";
import { cn } from "@/lib/utils";
import { NAV_ICONS, type NavSection } from "./nav-icons";
import { UserMenu } from "./user-menu";

function SidebarNav({ sections, onNavigate, subtitle }: { sections: NavSection[]; onNavigate?: () => void; subtitle: string }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-3 px-5">
        <div className="grid size-9 place-items-center rounded-xl bg-brand text-white shadow-lg shadow-black/20">
          <BadgeIndianRupee className="size-5" />
        </div>
        <div className="leading-tight">
          <p className="font-semibold text-white">LoanDesk</p>
          <p className="text-xs text-sidebar-foreground/60">{subtitle}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3 scrollbar-none">
        {sections.map((section, i) => (
          <div key={i} className="mb-5">
            {section.title && <p className="mb-1.5 px-3 text-[0.68rem] font-semibold tracking-[0.12em] text-sidebar-foreground/45 uppercase">{section.title}</p>}
            <ul className="grid gap-0.5">
              {section.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                        active ? "bg-sidebar-accent text-white" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-white",
                      )}
                    >
                      {active && <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-sidebar-primary" />}
                      <Icon className={cn("size-[1.1rem]", active ? "text-sidebar-primary" : "opacity-80")} />
                      <span className="flex-1 truncate">{item.label}</span>
                      {!!item.badge && (
                        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-sidebar-primary px-1.5 text-[0.7rem] font-semibold text-sidebar-primary-foreground tabular-nums">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

export function AppShell({
  sections, user, subtitle, children,
}: {
  sections: NavSection[];
  user: { name: string; email: string; role: string };
  subtitle: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <SidebarNav sections={sections} subtitle={subtitle} />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 border-0 p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav sections={sections} subtitle={subtitle} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-xl sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <div className="flex-1" />
          <ThemeSwitcher />
          <UserMenu user={user} />
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
