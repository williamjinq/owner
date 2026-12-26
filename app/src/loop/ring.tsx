import { useRef } from "react";
import { cn } from "@/lib/utils";
import { FRAGMENT } from "./shader";
import { useShader } from "./use-shader";

/** The living mark. `x`, `y` and `radius` are fractions of the canvas, and a
 *  change to them glides. */
export function Ring({
  radius,
  x = 0.5,
  y = 0.5,
  echo = 0,
  lapSeconds = 9,
  fast = false,
  fps = 60,
  className,
}: {
  /** Inner radius over the canvas height. The outline reaches twice as far. */
  radius: number;
  x?: number;
  y?: number;
  echo?: number;
  lapSeconds?: number;
  /** An owner is running: laps are quicker and the light is stronger. */
  fast?: boolean;
  fps?: number;
  className?: string;
}) {
  // Just before a lap closes: the most telling still.
  const lap = useRef(0.97);
  const boost = useRef(0);
  const at = useRef({ x, y, radius });
  const canvas = useShader(
    FRAGMENT,
    ({ width, height, dt, set }) => {
      boost.current += ((fast ? 1 : 0) - boost.current) * Math.min(1, dt * 3);
      lap.current = (lap.current + (dt / lapSeconds) * (1 + boost.current * 3)) % 1000;
      const p = at.current;
      const glide = dt ? 1 - Math.exp(-dt * 3.5) : 1;
      p.x += (x - p.x) * glide;
      p.y += (y - p.y) * glide;
      p.radius += (radius - p.radius) * glide;
      set("uCenter", width * p.x, height * (1 - p.y));
      set("uRadius", height * p.radius);
      set("uTime", lap.current);
      set("uEcho", echo);
      set("uGrain", 1);
      set("uBoost", boost.current);
      set("uAlpha", 1);
    },
    fps,
  );
  return <canvas ref={canvas} aria-hidden className={cn("pointer-events-none", className)} />;
}
