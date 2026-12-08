import { useId, type CSSProperties } from "react";

/** Accessible, dependency-free SVG charts that render on the server. */

export const CHART_PALETTE = [
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#a78bfa",
  "#fb7185",
  "#22d3ee",
] as const;

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const frac = value / exp;
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  return nice * exp;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function slug(text: string): string {
  return text.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
}

interface ChartEmptyProps {
  message: string;
  height?: number;
}

export function ChartEmpty({ message, height = 220 }: ChartEmptyProps) {
  return (
    <div
      className="flex items-center justify-center rounded-md border border-dashed text-center text-xs text-muted-foreground"
      style={{ height } as CSSProperties}
    >
      {message}
    </div>
  );
}

interface BarChartProps {
  title: string;
  data: ChartDatum[];
  /** Fixed upper bound for the y-axis (e.g. 100 for percentages). */
  maxValue?: number;
  valueSuffix?: string;
  emptyMessage?: string;
  height?: number;
}

export function BarChart({
  title,
  data,
  maxValue,
  valueSuffix = "",
  emptyMessage = "No data to chart yet.",
  height = 240,
}: BarChartProps) {
  const uid = useId().replace(/:/g, "");
  if (data.length === 0 || data.every((d) => d.value === 0)) {
    return <ChartEmpty message={emptyMessage} height={height} />;
  }

  const width = 520;
  const pad = { top: 18, right: 12, bottom: 44, left: 38 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const top = maxValue ?? niceMax(Math.max(...data.map((d) => d.value)));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const slot = innerW / data.length;
  const barW = Math.min(54, slot * 0.58);
  const gradPrefix = `bar-${slug(title)}-${uid}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
      className="h-auto max-h-[215px] w-full"
    >
      <title>{title}</title>
      <defs>
        {data.map((d, i) => {
          const c = d.color ?? CHART_PALETTE[i % CHART_PALETTE.length];
          return (
            <linearGradient
              key={i}
              id={`${gradPrefix}-${i}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={c} stopOpacity="1" />
              <stop offset="100%" stopColor={c} stopOpacity="0.45" />
            </linearGradient>
          );
        })}
      </defs>
      {ticks.map((t) => {
        const y = pad.top + innerH - t * innerH;
        return (
          <g key={t}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={t === 0 ? 0.35 : 0.1}
              strokeDasharray={t === 0 ? undefined : "3 4"}
            />
            <text
              x={pad.left - 6}
              y={y + 3}
              textAnchor="end"
              fontSize="9.5"
              fill="currentColor"
              fillOpacity="0.55"
            >
              {Math.round(top * t)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = Math.max(2, (Math.min(d.value, top) / top) * innerH);
        const x = pad.left + slot * i + (slot - barW) / 2;
        const y = pad.top + innerH - h;
        return (
          <g key={`${d.label}-${i}`}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={5}
              fill={`url(#${gradPrefix}-${i})`}
            >
              <title>{`${d.label}: ${d.value}${valueSuffix}`}</title>
            </rect>
            <text
              x={x + barW / 2}
              y={y - 5}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="currentColor"
            >
              {d.value}
              {valueSuffix}
            </text>
            <text
              x={x + barW / 2}
              y={height - pad.bottom + 16}
              textAnchor="middle"
              fontSize="10"
              fill="currentColor"
              fillOpacity="0.7"
            >
              {truncate(d.label, 14)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface LineChartProps {
  title: string;
  data: ChartDatum[];
  color?: string;
  emptyMessage?: string;
  height?: number;
}

export function LineChart({
  title,
  data,
  color = "#38bdf8",
  emptyMessage = "No activity recorded yet.",
  height = 240,
}: LineChartProps) {
  const uid = useId().replace(/:/g, "");
  if (data.length < 2 || data.every((d) => d.value === 0)) {
    return <ChartEmpty message={emptyMessage} height={height} />;
  }

  const width = 520;
  const pad = { top: 18, right: 14, bottom: 34, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const top = niceMax(Math.max(...data.map((d) => d.value)));
  const stepX = innerW / (data.length - 1);
  const pts = data.map((d, i) => ({
    x: pad.left + stepX * i,
    y: pad.top + innerH - (d.value / top) * innerH,
    ...d,
  }));
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${pad.left},${pad.top + innerH} ${line} ${pad.left + innerW},${pad.top + innerH}`;
  const gradId = `line-${slug(title)}-${uid}`;
  const labelEvery = Math.ceil(data.length / 7);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
      className="h-auto max-h-[215px] w-full"
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.38" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = pad.top + innerH - t * innerH;
        return (
          <g key={t}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={t === 0 ? 0.35 : 0.1}
              strokeDasharray={t === 0 ? undefined : "3 4"}
            />
            <text
              x={pad.left - 6}
              y={y + 3}
              textAnchor="end"
              fontSize="9.5"
              fill="currentColor"
              fillOpacity="0.55"
            >
              {Math.round(top * t)}
            </text>
          </g>
        );
      })}
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {pts.map((p, i) => (
        <g key={`${p.label}-${i}`}>
          <circle
            cx={p.x}
            cy={p.y}
            r={3.4}
            style={{ fill: "hsl(var(--card))" }}
            stroke={color}
            strokeWidth="2"
          >
            <title>{`${p.label}: ${p.value}`}</title>
          </circle>
          {i % labelEvery === 0 || i === pts.length - 1 ? (
            <text
              x={p.x}
              y={height - pad.bottom + 16}
              textAnchor="middle"
              fontSize="9.5"
              fill="currentColor"
              fillOpacity="0.7"
            >
              {p.label}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

interface PieChartProps {
  title: string;
  data: ChartDatum[];
  centerLabel?: string;
  emptyMessage?: string;
  size?: number;
}

export function PieChart({
  title,
  data,
  centerLabel = "Total",
  emptyMessage = "No data to chart yet.",
  size = 200,
}: PieChartProps) {
  const slices = data.filter((d) => d.value > 0);
  const total = slices.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) {
    return <ChartEmpty message={emptyMessage} height={size} />;
  }

  const r = size / 2 - 6;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = r * 0.58;
  let angle = -Math.PI / 2;

  const arcs = slices.map((d, i) => {
    const color = d.color ?? CHART_PALETTE[i % CHART_PALETTE.length];
    const fraction = d.value / total;
    const sweep = fraction * Math.PI * 2;

    if (slices.length === 1) {
      return { d, color, fraction, path: null as string | null };
    }

    const a0 = angle;
    const a1 = angle + sweep;
    angle = a1;
    const large = sweep > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) =>
      `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
    const path = `M ${p(r, a0)} A ${r} ${r} 0 ${large} 1 ${p(r, a1)} L ${p(innerR, a1)} A ${innerR} ${innerR} 0 ${large} 0 ${p(innerR, a0)} Z`;
    return { d, color, fraction, path };
  });

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={title}
        className="h-auto w-[144px] shrink-0"
      >
        <title>{title}</title>
        {arcs.map(({ d, color, path }, i) =>
          path ? (
            <path
              key={`${d.label}-${i}`}
              d={path}
              fill={color}
              style={{ stroke: "hsl(var(--card))" }}
              strokeWidth="2"
            >
              <title>{`${d.label}: ${d.value}`}</title>
            </path>
          ) : (
            <circle
              key={`${d.label}-${i}`}
              cx={cx}
              cy={cy}
              r={(r + innerR) / 2}
              fill="none"
              stroke={color}
              strokeWidth={r - innerR}
            >
              <title>{`${d.label}: ${d.value}`}</title>
            </circle>
          )
        )}
        <text
          x={cx}
          y={cy + 2}
          textAnchor="middle"
          fontSize="22"
          fontWeight="700"
          fill="currentColor"
        >
          {total}
        </text>
        <text
          x={cx}
          y={cy + 18}
          textAnchor="middle"
          fontSize="9.5"
          fill="currentColor"
          fillOpacity="0.6"
        >
          {centerLabel}
        </text>
      </svg>
      <ul className="grid w-full max-w-[230px] gap-1.5 text-xs">
        {arcs.map(({ d, color, fraction }, i) => (
          <li key={`${d.label}-${i}`} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: color }}
              aria-hidden="true"
            />
            <span className="truncate text-muted-foreground">{d.label}</span>
            <span className="ml-auto shrink-0 pl-2 font-semibold tabular-nums">
              {d.value}{" "}
              <span className="font-normal text-muted-foreground">
                ({Math.round(fraction * 100)}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
