import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Screen inside the mobile frame: sticky top bar + scrolling content. */
export function MobilePage({ title, subtitle, back, actions, children, className }: {
  title: string;
  subtitle?: React.ReactNode;
  back?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="z-20 flex h-14 shrink-0 items-center gap-1 border-b bg-background/90 px-2 backdrop-blur-xl">
        {back ? (
          <Link href={back} className="grid size-10 place-items-center rounded-full text-foreground active:bg-muted" aria-label="Back"><ChevronLeft className="size-6" /></Link>
        ) : <span className="w-2" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.05rem] leading-tight font-semibold">{title}</h1>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </header>
      <main className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-24", className)}>{children}</main>
    </div>
  );
}

export function MCard({ className, children, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border bg-card p-4 shadow-xs", className)} {...props}>{children}</div>;
}

export function MSection({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mb-6", className)}>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function MStat({ label, value, hint, tone = "primary", icon: Icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "primary" | "success" | "warning" | "danger" | "info"; icon?: React.ComponentType<{ className?: string }> }) {
  const toneCls = {
    primary: "bg-primary/12 text-primary", success: "bg-success/15 text-emerald-600 dark:text-emerald-300",
    warning: "bg-warning/20 text-amber-600 dark:text-amber-300", danger: "bg-destructive/12 text-destructive", info: "bg-info/15 text-sky-600 dark:text-sky-300",
  }[tone];
  return (
    <div className="rounded-2xl border bg-card p-3.5 shadow-xs">
      <div className="flex items-center gap-2">
        {Icon && <span className={cn("grid size-8 place-items-center rounded-lg", toneCls)}><Icon className="size-4" /></span>}
        <p className="text-xs leading-tight font-medium text-muted-foreground">{label}</p>
      </div>
      <p className="mt-2 text-xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[0.7rem] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Floating action button positioned above the bottom nav, inside the frame. */
export function Fab({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="absolute right-4 bottom-20 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-lg shadow-primary/30 active:scale-95">
      {children}
    </button>
  );
}

export function MEmpty({ icon: Icon, title, description }: { icon: React.ComponentType<{ className?: string }>; title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon className="size-6" /></span>
      <p className="font-medium">{title}</p>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}
