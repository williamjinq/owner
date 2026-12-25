// A single-series line. The latest value is the headline; hovering shows any
// point, and a visually hidden table carries the numbers for screen readers.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { MethodChange, MetricPoint } from "@shared/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const PAD = { top: 10, right: 6, bottom: 20, left: 6 };

const day = (ms: number) =>
  new Date(ms).toLocaleDateString("en", { month: "short", day: "numeric" });

export function MetricChart({
  name,
  points,
  large = false,
  marks = [],
}: {
  name: string;
  points: MetricPoint[];
  large?: boolean;
  /** Changes to its method, marked on the day they were kept. */
  marks?: MethodChange[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [hover, setHover] = useState<number | null>(null);
  const h = large ? 188 : 76;
  const id = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = useMemo(() => [...points].sort((a, b) => a.ts - b.ts), [points]);
  const first = data[0];
  const last = data[data.length - 1];

  const xy = useMemo(() => {
    const values = data.map((p) => p.value);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (lo === hi) {
      lo -= 1;
      hi += 1;
    }
    const span = last.ts - first.ts || 1;
    return data.map(
      (p) =>
        [
          PAD.left + ((p.ts - first.ts) / span) * (w - PAD.left - PAD.right),
          PAD.top + (1 - (p.value - lo) / (hi - lo)) * (h - PAD.top - PAD.bottom),
        ] as const,
    );
  }, [data, first, last, w, h]);

  function onMove(e: React.PointerEvent) {
    const x = e.clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    xy.forEach(([px], i) => {
      if (Math.abs(px - x) < Math.abs(xy[best][0] - x)) best = i;
    });
    setHover(best);
  }

  const line = xy.map((p) => p.join(",")).join(" ");
  const placed = marks
    .map((m) => ({ ...m, ts: new Date(`${m.date}T12:00`).getTime() }))
    .filter((m) => m.ts >= first.ts && m.ts <= last.ts)
    .map((m) => ({ ...m, x: PAD.left + ((m.ts - first.ts) / (last.ts - first.ts || 1)) * (w - PAD.left - PAD.right) }));

  const at = hover != null && hover < data.length ? hover : null;
  const shown = at != null ? data[at] : last;
  const delta = last.value - first.value;

  return (
    <figure className="tactile-card min-w-0 rounded-lg bg-card px-3.5 pb-1.5 pt-2.5">
      <figcaption className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
        <span className="min-w-0 truncate" title={name}>
          {name}
        </span>
        <span className="shrink-0 tabular-nums">
          {at != null
            ? day(shown.ts)
            : data.length > 1 &&
              `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${formatNumber(Math.abs(delta))} since ${day(first.ts)}`}
        </span>
      </figcaption>
      <div
        className={cn(
          "mt-0.5 font-semibold tracking-tight tabular-nums text-foreground",
          large ? "text-[32px] font-medium leading-tight" : "text-xl",
        )}
      >
        {formatNumber(shown.value)}
      </div>
      <div ref={box} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {data.length > 1 ? (
          <svg width={w} height={h} role="img" aria-label={`${name} over time`} className="block">
            <line
              x1={PAD.left}
              x2={w - PAD.right}
              y1={h - PAD.bottom}
              y2={h - PAD.bottom}
              className="stroke-border"
            />
            <defs>
              <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1={PAD.left} x2={w - PAD.right} y1="0" y2="0">
                <stop stopColor="#3f5bff" />
                <stop offset=".6" stopColor="#c3cfff" />
                <stop offset="1" stopColor="#ff7a3d" />
              </linearGradient>
              <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#fff" stopOpacity=".17" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
                <polygon
                  points={`${xy[0][0]},${h - PAD.bottom} ${line} ${xy[xy.length - 1][0]},${h - PAD.bottom}`}
                  fill={`url(#${id}f)`}
                />
              </mask>
            </defs>
            <rect width={w} height={h} fill={`url(#${id}l)`} mask={`url(#${id}m)`} />
            {placed.map((m, i) => (
              <g key={i}>
                <title>{`${day(m.ts)}, kept: ${m.rule}`}</title>
                <line x1={m.x} x2={m.x} y1={PAD.top} y2={h - PAD.bottom} className="stroke-white/15" strokeDasharray="2 4" />
                <circle cx={m.x} cy={h - PAD.bottom} r={3.5} className="fill-hot stroke-card" strokeWidth={2} />
                <rect x={m.x - 8} y={0} width={16} height={h} fill="transparent" />
              </g>
            ))}
            {[6, 1.75].map((width) => (
              <polyline
                key={width}
                points={line}
                pathLength={1}
                fill="none"
                stroke={`url(#${id}l)`}
                strokeWidth={width}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="draw-in"
                style={width > 2 ? { filter: "blur(6px)", opacity: 0.7 } : undefined}
              />
            ))}
            {at != null && (
              <line
                x1={xy[at][0]}
                x2={xy[at][0]}
                y1={PAD.top}
                y2={h - PAD.bottom}
                className="stroke-border-strong"
              />
            )}
            <circle
              cx={xy[at ?? data.length - 1][0]}
              cy={xy[at ?? data.length - 1][1]}
              r={3.5}
              className={at === null ? "fill-hot stroke-card" : "fill-white stroke-card"}
              strokeWidth={2}
            />
            <text x={PAD.left} y={h - 5} className="fill-muted-foreground text-[10.5px]">
              {day(first.ts)}
            </text>
            <text
              x={w - PAD.right}
              y={h - 5}
              textAnchor="end"
              className="fill-muted-foreground text-[10.5px]"
            >
              {day(last.ts)}
            </text>
          </svg>
        ) : (
          <p className="py-3 text-xs text-muted-foreground">One reading so far.</p>
        )}
      </div>
      {placed.length > 0 && (
        <p className="flex items-center gap-1.5 pb-1.5 pt-1 text-xs text-muted-foreground">
          <span aria-hidden className="size-1.5 rounded-full bg-hot" />
          Days it kept a change to its own rules
        </p>
      )}
      <table className="sr-only">
        <caption>{name}</caption>
        <tbody>
          {data.map((p, i) => (
            <tr key={i}>
              <td>{day(p.ts)}</td>
              <td>{p.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
