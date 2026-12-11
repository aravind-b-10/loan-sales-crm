import type { Metadata } from "next";
import { BadgeIndianRupee, FileCheck2, PhoneCall, TrendingUp } from "lucide-react";
import { LoginForm } from "./login-form";
import { ThemeSwitcher } from "@/components/shared/theme-switcher";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const expired = sp.expired === "1";
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-[28rem] rounded-full bg-black/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <BadgeIndianRupee className="size-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight">LoanDesk CRM</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">From first call to disbursal — in one place.</h2>
          <p className="mt-4 text-white/80">Assign leads every morning, hit 100 calls a day, collect documents and track every bank application until the money lands.</p>
          <div className="mt-10 grid grid-cols-3 gap-3">
            {[
              { icon: PhoneCall, label: "Calls / day", value: "100" },
              { icon: FileCheck2, label: "Doc checks", value: "Signed" },
              { icon: TrendingUp, label: "Live funnel", value: "IST" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-white/12 p-4 ring-1 ring-white/20 backdrop-blur">
                <s.icon className="size-5 opacity-90" />
                <p className="mt-3 text-xl font-semibold">{s.value}</p>
                <p className="text-xs text-white/75">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/60">© {new Date().getFullYear()} LoanDesk · Built for loan intermediaries</p>
      </aside>

      <main className="relative flex items-center justify-center p-6 sm:p-10">
        <ThemeSwitcher className="absolute top-4 right-4" />
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-brand text-white"><BadgeIndianRupee className="size-5" /></div>
            <span className="text-lg font-semibold">LoanDesk CRM</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to your {next?.startsWith("/mobile") ? "mobile admin " : ""}workspace.</p>
          {expired && (
            <p className="mt-4 rounded-lg bg-warning/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">Your session ended. Please sign in again.</p>
          )}
          <LoginForm next={next} />
        </div>
      </main>
    </div>
  );
}
