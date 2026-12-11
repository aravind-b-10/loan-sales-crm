import { colorVar, type ChartColor } from "./chart-colors";

/**
 * Tiny calls-vs-target sparkline (pure SVG, server-renderable). The value line is the
 * accent; the target is a thin neutral line; the latest point carries an end dot.
 */
export function Sparkline({ values, reference, labels, width = 132, height = 34, color = "chart-1", label }: {
  values: number[];
  reference?: number[];
  labels?: string[];
  width?: number;
  height?: number;
  color?: ChartColor;
  label: string;
}) {
  if (values.length === 0) return null;
  const pad = 4;
  const max = Math.max(1, ...values, ...(reference ?? []));
  const x = (i: number) => (values.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1));
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  const path = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  const c = colorVar(color);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="overflow-visible">
      <title>{label}</title>
      {reference && <path d={path(reference)} fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.55} strokeWidth={1.25} strokeLinejoin="round" />}
      <path d={`${path(values)} L${x(last).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`} fill={c} fillOpacity={0.1} stroke="none" />
      <path d={path(values)} fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {values.map((v, i) => (
        <rect key={i} x={x(i) - (width / values.length) / 2} y={0} width={width / values.length} height={height} fill="transparent">
          <title>{`${labels?.[i] ?? ""} ${v} calls${reference ? ` / target ${reference[i]}` : ""}`.trim()}</title>
        </rect>
      ))}
      <circle cx={x(last)} cy={y(values[last]!)} r={3.5} fill={c} stroke="var(--card)" strokeWidth={2} />
    </svg>
  );
}
