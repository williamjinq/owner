import { useEffect, useRef } from "react";
import { VERTEX } from "./shader";

export interface Frame {
  width: number;
  height: number;
  dpr: number;
  /** Seconds since the last frame, 0 for a still. */
  dt: number;
  set(name: string, ...values: number[]): void;
  setArray(name: string, values: number[]): void;
}

const still = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Runs a full-canvas fragment shader. It stops when the canvas is off screen
 *  or the window is hidden, and draws single stills under reduced motion.
 *  Without WebGL the canvas stays empty and the page still works. */
export function useShader(fragment: string, draw: (frame: Frame) => void, fps = 60) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  const redraw = useRef(() => {});

  useEffect(() => {
    latest.current = draw;
    if (still.matches) redraw.current();
  });

  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    if (!el || !gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, "a");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const places = new Map<string, WebGLUniformLocation | null>();
    const place = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const paint = (dt: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(el.clientWidth * dpr);
      const height = Math.round(el.clientHeight * dpr);
      if (!width || !height) return;
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      gl.viewport(0, 0, width, height);
      const set = (name: string, ...v: number[]) =>
        v.length === 2 ? gl.uniform2f(place(name), v[0], v[1]) : gl.uniform1f(place(name), v[0]);
      set("uSize", width, height);
      set("uDpr", dpr);
      latest.current({
        width,
        height,
        dpr,
        dt,
        set,
        setArray: (name, values) => gl.uniform1fv(place(name), values),
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      if (dt < 0.9 / fps) return;
      last = now;
      paint(Math.min(dt, 0.1));
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (still.matches) paint(0);
      else if (visible) raf = requestAnimationFrame(loop);
    };
    redraw.current = () => paint(0);
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    seen.observe(el);
    const sized = new ResizeObserver(() => still.matches && paint(0));
    sized.observe(el);
    still.addEventListener("change", start);
    start();
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      sized.disconnect();
      still.removeEventListener("change", start);
      redraw.current = () => {};
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [fragment, fps]);

  return canvas;
}
