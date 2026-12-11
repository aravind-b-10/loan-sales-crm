import { cn } from "@/lib/utils";
import { colorVar, type ChartColor } from "./chart-colors";

export type BarListItem = {
  key: string;
  label: React.ReactNode;
  value: number;
  /** Text shown at the bar's end (one number). */
  display: string;
  /** Secondary detail shown under the label / in the tooltip. */
  detail?: string;
  /** Plain-text name for the hover tooltip and screen readers. */
  name: string;
  color?: ChartColor;
  /** De-emphasise (gray) this bar. */
  muted?: boolean;
};

/**
 * Ranked horizontal bars (one series → one colour). Bars grow from a shared baseline,
 * are capped in thickness, and carry a single value at their end.
 */
export function BarList({ items, color = "chart-1", className, max }: { items: BarListItem[]; color?: ChartColor; className?: string; max?: number }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className={cn("grid gap-3", className)}>
      {items.map((item) => {
        const w = item.value > 0 ? Math.max(1.5, (item.value / top) * 100) : 0;
        const fill = item.muted ? "color-mix(in oklch, var(--muted-foreground) 45%, transparent)" : colorVar(item.color ?? color);
        return (
          <li key={item.key} className="group grid gap-1.5" title={`${item.name}: ${item.display}${item.detail ? ` · ${item.detail}` : ""}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{item.label}</span>
              <span className="shrink-0 font-medium tabular-nums">{item.display}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted/70" role="img" aria-label={`${item.name}: ${item.display}`}>
              <div className="h-full rounded-full transition-[width] duration-500 group-hover:brightness-110" style={{ width: `${w}%`, background: fill }} />
            </div>
            {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
          </li>
        );
      })}
    </ul>
  );
}
