import { useId } from "react";
import type { MetricPoint } from "@shared/types";
import { cn } from "@/lib/utils";

const W = 300;
const H = 56;

/** The shape of a metric, without axes. The card next to it has the numbers. */
export function Sparkline({ points, className }: { points: MetricPoint[]; className?: string }) {
  const id = useId();
  if (points.length < 2) return <div className={className} />;
  const data = [...points].sort((a, b) => a.ts - b.ts);
  const values = data.map((p) => p.value);
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const t0 = data[0].ts;
  const time = data[data.length - 1].ts - t0 || 1;
  const line = data
    .map((p) => `${(((p.ts - t0) / time) * W).toFixed(1)},${(H - 4 - ((p.value - lo) / span) * (H - 10)).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className={cn("block", className)}>
      <defs>
        <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
          <stop stopColor="#3f5bff" />
          <stop offset=".6" stopColor="#c3cfff" />
          <stop offset="1" stopColor="#ff7a3d" />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".2" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}m`}>
          <polygon points={`0,${H} ${line} ${W},${H}`} fill={`url(#${id}f)`} />
        </mask>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}l)`} mask={`url(#${id}m)`} />
      <polyline
        points={line}
        fill="none"
        stroke={`url(#${id}l)`}
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
