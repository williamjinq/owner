// An owner's method history as a small still: the same curve as the replay, so
// every owner gets its own figure. Plain SVG, because a gallery of live
// shaders would run out of WebGL contexts.
import { useMemo } from "react";
import type { Method } from "@shared/types";
import { methodSteps, recentSteps } from "@/lib/replay";
import { cn } from "@/lib/utils";
import { spiralAt, spiralLayout } from "./spiral";

const COLD = [63, 91, 255];
const PALE = [205, 215, 255];
const HOT = [255, 122, 61];

function tint(k: number): string {
  const [a, b, f] = k < 0.7 ? [COLD, PALE, k / 0.7] : [PALE, HOT, (k - 0.7) / 0.3];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(" ")})`;
}

export function SpiralGlyph({ method, className }: { method: Method; className?: string }) {
  const { pieces, nodes, head } = useMemo(() => {
    const steps = recentSteps(methodSteps(method));
    const last = steps.length - 1;
    const { gap, total } = spiralLayout(last);
    const scale = 40 / 2 ** Math.max(total, 1.2);
    const at = (turn: number) => spiralAt(turn).map((v) => (v * scale + 50).toFixed(2)).join(" ");
    const pieces = [];
    for (let i = 1; i <= last; i++) {
      // Short pieces, because SVG has no gradient along a path.
      const parts = 8;
      for (let j = 0; j < parts; j++) {
        const from = (i - 1 + j / parts) * gap;
        const points = [0, 0.5, 1.04].map((f) => at(from + (f * gap) / parts));
        pieces.push({
          d: `M${points.join("L")}`,
          color: tint((i - 1 + (j + 0.5) / parts) / last),
          faint: steps[i].kind === "reverted",
        });
      }
    }
    const nodes = steps.map((s, i) => ({ at: at(i * gap).split(" "), reverted: s.kind === "reverted" }));
    return { pieces, nodes, head: nodes[last] };
  }, [method]);

  const lines = (width: number) =>
    pieces.map((p, i) => (
      <path key={i} d={p.d} stroke={p.color} strokeWidth={width} opacity={p.faint ? 0.35 : 1} fill="none" />
    ));
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn("overflow-visible", className)}>
      <g className="blur-[5px]" opacity={0.75}>
        {lines(4.5)}
        <circle cx={head.at[0]} cy={head.at[1]} r={8} fill="#ff6a2b" />
      </g>
      {lines(1.5)}
      {nodes.map((n, i) => (
        <circle
          key={i}
          cx={n.at[0]}
          cy={n.at[1]}
          r={n === head ? 2.8 : 1.6}
          className={n.reverted ? "fill-card stroke-destructive" : "fill-white"}
          strokeWidth={n.reverted ? 1 : 0}
        />
      ))}
    </svg>
  );
}
