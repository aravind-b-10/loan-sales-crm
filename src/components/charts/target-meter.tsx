import { cn } from "@/lib/utils";

/** Severity tone of an achievement percentage: met → success, on the way → primary, behind → warning. */
export function achievementTone(pct: number) {
  return pct >= 100 ? "success" : pct >= 60 ? "primary" : "warning";
}

const FILL = { success: "bg-success", primary: "bg-primary", warning: "bg-warning" } as const;
const TRACK = { success: "bg-success/15", primary: "bg-primary/12", warning: "bg-warning/20" } as const;

/** Thin calls-vs-target meter; the track is a light step of the fill's hue so state reads across the bar. */
export function TargetMeter({ value, target, className, showLabel = true }: { value: number; target: number; className?: string; showLabel?: boolean }) {
  const pct = target > 0 ? Math.round((value / target) * 100) : 0;
  const tone = achievementTone(pct);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className={cn("h-2 flex-1 overflow-hidden rounded-full", TRACK[tone])}
        role="meter" aria-valuemin={0} aria-valuemax={target} aria-valuenow={value} aria-label={`${value} of ${target} calls`}
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500", FILL[tone])} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {showLabel && <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums"><span className="font-medium text-foreground">{value}</span> / {target}</span>}
    </div>
  );
}

/** Circular progress for a single headline figure. */
export function ProgressRing({ value, target, size = 132, children }: { value: number; target: number; size?: number; children?: React.ReactNode }) {
  const pct = target > 0 ? value / target : 0;
  const tone = achievementTone(Math.round(pct * 100));
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = tone === "success" ? "var(--success)" : tone === "warning" ? "var(--warning)" : "var(--primary)";
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${value} of ${target} (${Math.round(pct * 100)}%)`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.15} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, pct))} className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
