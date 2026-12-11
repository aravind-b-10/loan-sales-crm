"use client";

import { useId } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { colorVar, formatDayKey, formatDayKeyLong, type ChartColor } from "./chart-colors";

export type SeriesSpec = {
  key: string;
  label: string;
  color: ChartColor;
  /** area = filled line (the main measure), line = plain 2px line, reference = thin neutral line (targets), bar = column. */
  kind: "area" | "line" | "reference" | "bar";
};

type Datum = { day: string } & Record<string, number | string | null>;

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en-IN");
const tick = (v: number) => (Math.abs(v) >= 10_000 ? compact.format(v) : full.format(v));

type TipProps = { active?: boolean; label?: string | number; payload?: ReadonlyArray<{ dataKey?: unknown; value?: unknown }> };

function ChartTooltip({ active, label, payload, series }: TipProps & { series: SeriesSpec[] }) {
  if (!active || !payload?.length || typeof label !== "string") return null;
  const values = new Map(payload.map((p) => [String(p.dataKey), p.value]));
  return (
    <div className="min-w-40 rounded-xl border bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-lg">
      <p className="mb-1.5 font-medium">{formatDayKeyLong(label)}</p>
      <div className="grid gap-1">
        {series.map((s) => {
          const v = values.get(s.key);
          if (v === undefined || v === null) return null;
          return (
            <div key={s.key} className="flex items-center gap-2">
              <SeriesKey spec={s} />
              <span className="text-muted-foreground">{s.label}</span>
              <span className="ml-auto pl-3 font-medium tabular-nums">{full.format(Number(v))}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SeriesKey({ spec }: { spec: SeriesSpec }) {
  if (spec.kind === "bar") return <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorVar(spec.color) }} />;
  return (
    <span
      className={cn("h-0.5 w-3 shrink-0 rounded-full", spec.kind === "reference" && "opacity-70")}
      style={{ background: spec.kind === "reference" ? "var(--muted-foreground)" : colorVar(spec.color) }}
    />
  );
}

export function ChartLegend({ series, className }: { series: SeriesSpec[]; className?: string }) {
  if (series.length < 2) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <SeriesKey spec={s} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Daily time series on ONE value axis (all series share a unit). Crosshair tooltip on hover,
 * legend above, an accessible table for screen readers.
 */
export function TimeSeriesChart({ data, series, height = 260, className, caption }: {
  data: Datum[];
  series: SeriesSpec[];
  height?: number;
  className?: string;
  caption: string;
}) {
  const gid = `ts${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ticks = data.length > 16 ? Math.ceil(data.length / 8) : data.length > 8 ? 1 : 0;
  return (
    <figure className={cn("grid gap-3", className)}>
      <ChartLegend series={series} />
      <div style={{ height }} className="-ml-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="22%">
            <defs>
              {series.filter((s) => s.kind === "area").map((s) => (
                <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colorVar(s.color)} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={colorVar(s.color)} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
            <XAxis
              dataKey="day"
              tickFormatter={formatDayKey}
              interval={ticks}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickMargin={8}
              minTickGap={8}
            />
            <YAxis
              width={44}
              tickFormatter={tick}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeOpacity: 0.35, strokeWidth: 1, fill: "var(--muted)", fillOpacity: 0.5 }}
              content={(p: TipProps) => <ChartTooltip {...p} series={series} />}
              isAnimationActive={false}
            />
            {series.map((s) => {
              const color = colorVar(s.color);
              if (s.kind === "bar") {
                return <Bar key={s.key} dataKey={s.key} name={s.label} fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />;
              }
              if (s.kind === "area") {
                return (
                  <Area
                    key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={color} strokeWidth={2}
                    fill={`url(#${gid}-${s.key})`} dot={false}
                    activeDot={{ r: 4.5, fill: color, stroke: "var(--card)", strokeWidth: 2 }}
                    strokeLinecap="round" strokeLinejoin="round" isAnimationActive={false}
                  />
                );
              }
              const ref = s.kind === "reference";
              return (
                <Line
                  key={s.key} type={ref ? "linear" : "monotone"} dataKey={s.key} name={s.label}
                  stroke={ref ? "var(--muted-foreground)" : color} strokeOpacity={ref ? 0.7 : 1} strokeWidth={ref ? 1.5 : 2}
                  dot={false} activeDot={ref ? false : { r: 4.5, fill: color, stroke: "var(--card)", strokeWidth: 2 }}
                  strokeLinecap="round" strokeLinejoin="round" connectNulls isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr><th scope="col">Date</th>{series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}><th scope="row">{d.day}</th>{series.map((s) => <td key={s.key}>{d[s.key] ?? ""}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
