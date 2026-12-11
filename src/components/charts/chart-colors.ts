/**
 * Chart colours are theme tokens resolved at runtime (light/dark + accent themes),
 * never hex. Categorical slots are assigned in fixed order: chart-1, chart-2, …
 */
export type ChartColor = "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5" | "primary" | "success" | "warning" | "destructive" | "muted";

export const colorVar = (c: ChartColor) => (c === "muted" ? "var(--muted-foreground)" : `var(--${c})`);

const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const dayLongFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** "2026-12-10" → "10 Dec" (date keys are already IST calendar days). */
export const formatDayKey = (key: string) => dayFmt.format(new Date(`${key}T00:00:00.000Z`));
export const formatDayKeyLong = (key: string) => dayLongFmt.format(new Date(`${key}T00:00:00.000Z`));
