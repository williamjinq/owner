// The second loop, played back. Every change the owner made to its own rules is
// a point on a spiral that doubles with each lap; stepping through it shows the
// rules it had then, next to how well it was doing.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import type { MethodChange, OwnerSnapshot } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDay, formatNumber } from "@/lib/format";
import {
  methodSteps,
  metricBy,
  metricSeries,
  predictionsBy,
  readReplaced,
  recentSteps,
  sameRule,
  type Step,
  type StepKind,
} from "@/lib/replay";
import { cn } from "@/lib/utils";
import { SPIRAL } from "@/loop/shader";
import { spiralAt, spiralLayout } from "@/loop/spiral";
import { useShader } from "@/loop/use-shader";
import { Empty, SectionTitle } from "./common";

const KIND: Record<StepKind, { label: string; badge: "success" | "destructive" | "default" | "warning" }> = {
  start: { label: "Day one", badge: "default" },
  kept: { label: "Kept", badge: "success" },
  reverted: { label: "Reverted", badge: "destructive" },
  extended: { label: "Trial extended", badge: "default" },
  unknown: { label: "Changed", badge: "default" },
  trial: { label: "On trial now", badge: "warning" },
};

const SECONDS_PER_STEP = 2.6;
const STAGE = 372;
/** Of the whole stage. The canvas spans all of it so the glow is never cut off. */
const CENTER = { x: 0.256, y: 0.5 };

// Plays by itself once per owner, then waits to be asked.
const played = new Set<string>();

export function Method({ owner }: { owner: OwnerSnapshot }) {
  const all = useMemo(() => methodSteps(owner.method), [owner.method]);
  const steps = useMemo(() => recentSteps(all), [all]);

  if (!owner.method.rules.length && all.length === 1) {
    return <Empty>METHOD.md has no rules yet.</Empty>;
  }
  return (
    <div className="grid gap-6">
      <Replay key={steps.length} owner={owner} steps={steps} />
      {owner.method.history.length > 0 && <History list={owner.method.history} />}
    </div>
  );
}

function Replay({ owner, steps }: { owner: OwnerSnapshot; steps: Step[] }) {
  const last = steps.length - 1;
  const [index, setIndex] = useState(() => {
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return played.has(owner.home) || quiet ? last : 0;
  });
  const [playing, setPlaying] = useState(index < last);
  const step = steps[index];

  useEffect(() => {
    played.add(owner.home);
  }, [owner.home]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex(index + 1), (index === 0 ? 1.5 : SECONDS_PER_STEP) * 1000);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  const go = useCallback(
    (to: number) => {
      setPlaying(false);
      setIndex(Math.max(0, Math.min(last, to)));
    },
    [last],
  );
  const toggle = () => {
    if (!playing && index >= last) setIndex(0);
    setPlaying(!playing);
  };

  return (
    <>
      <section
        aria-label="How its method changed"
        className="relative -mx-5 -mt-4 grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] overflow-hidden bg-stage"
        style={{ height: STAGE }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(index + 1);
          if (e.key === "ArrowLeft") go(index - 1);
        }}
      >
        <Spiral steps={steps} index={index} onSelect={go} />
        <div className="relative flex min-w-0 flex-col py-5 pr-5">
          <Readout owner={owner} step={step} latest={index === last} />
          <div key={index} aria-live="polite" className="step-in mt-5 min-h-0 flex-1 overflow-hidden">
            <StepText step={step} />
          </div>
          {last > 0 && (
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={toggle}>
                {playing ? (
                  <Pause className="size-3.5" />
                ) : index >= last ? (
                  <RotateCcw className="size-3.5" />
                ) : (
                  <Play className="size-3.5" />
                )}
                {playing ? "Pause" : index >= last ? "Replay" : "Play"}
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Previous change"
                disabled={index === 0}
                onClick={() => go(index - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Next change"
                disabled={index === last}
                onClick={() => go(index + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </section>
      <Rules step={step} latest={index === last} />
    </>
  );
}

function Spiral({
  steps,
  index,
  onSelect,
}: {
  steps: Step[];
  index: number;
  onSelect: (i: number) => void;
}) {
  const last = steps.length - 1;
  const { gap, total } = spiralLayout(last);
  const start = (STAGE * 0.385) / 2 ** Math.max(total, 1.2);
  const progress = useRef(index * gap);
  const time = useRef(0);
  const arrived = useRef(9);
  const segments = useMemo(
    () => Array.from({ length: 24 }, (_, i) => (steps[i + 1]?.kind === "reverted" ? 0 : 1)),
    [steps],
  );

  const canvas = useShader(SPIRAL, ({ width, height, dpr, dt, set, setArray }) => {
    const target = index * gap;
    // dt is 0 for a still, which should show the end state.
    progress.current = dt
      ? progress.current + (target - progress.current) * (1 - Math.exp(-dt * 2.6))
      : target;
    const there = Math.abs(target - progress.current) < 0.03;
    // Restarts while the light is on its way, so the wave follows its landing.
    arrived.current = there ? arrived.current + dt : dt ? 0 : 9;
    set("uArrive", there ? arrived.current : 9);
    time.current = (time.current + dt) % 600;
    set("uCenter", width * CENTER.x, height * (1 - CENTER.y));
    set("uRadius", start * dpr);
    set("uTime", time.current);
    set("uProgress", progress.current);
    set("uTotal", total);
    set("uStep", gap || 1);
    setArray("uSeg", segments);
  });

  return (
    <div>
      <canvas
        ref={canvas}
        aria-hidden
        className="absolute inset-0 size-full [mask-image:linear-gradient(to_bottom,black_82%,transparent)]"
      />
      {steps.map((s, i) => {
        const [x, y] = spiralAt(i * gap);
        const reached = i <= index;
        return (
          <button
            key={i}
            type="button"
            aria-label={`${KIND[s.kind].label}${s.date ? `, ${formatDay(s.date)}` : ""}${s.rule ? `: ${s.rule}` : ""}`}
            aria-current={i === index ? "step" : undefined}
            onClick={() => onSelect(i)}
            style={{
              left: `calc(${CENTER.x * 100}% + ${x * start}px)`,
              top: `calc(${CENTER.y * 100}% + ${y * start}px)`,
            }}
            className="focus-ring group absolute z-10 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
          >
            <span
              className={cn(
                "block rounded-full transition-all duration-500 group-hover:scale-125",
                i === index ? "size-3.5" : "size-2",
                !reached && "bg-white/20",
                reached && s.kind === "reverted" && "border-[1.5px] border-destructive bg-stage",
                reached && s.kind !== "reverted" && "bg-white",
                i === index && "shadow-[0_0_0_5px_rgb(255_110_40/0.22),0_0_22px_4px_rgb(255_110_40/0.55)]",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

function Readout({ owner, step, latest }: { owner: OwnerSnapshot; step: Step; latest: boolean }) {
  const [name, points] = useMemo(
    () => metricSeries(owner.metrics, owner.northStar)[0] ?? ["", []],
    [owner.metrics, owner.northStar],
  );
  const date = latest ? "9999-12-31" : step.date;
  const first = points.length ? points.reduce((a, b) => (b.ts < a.ts ? b : a)).value : null;
  const value = date ? metricBy(points, date) : first;
  const bets = date ? predictionsBy(owner.experiments, date) : { right: 0, of: 0 };
  return (
    <dl className="grid grid-cols-2 gap-6">
      <div className="min-w-0">
        <dt className="truncate text-xs text-muted-foreground" title={name}>
          {name || "Metric"}
        </dt>
        <dd className="mt-1 text-[28px] font-medium leading-none tracking-tight tabular-nums">
          {value === null ? "—" : <Counter value={value} />}
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Predictions right</dt>
        <dd className="mt-1 text-[28px] font-medium leading-none tracking-tight tabular-nums">
          {bets.of ? (
            <>
              {bets.right}
              <span className="text-xl text-muted-foreground"> of {bets.of}</span>
            </>
          ) : (
            <span className="text-xl leading-[28px] text-muted-foreground">None due yet</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

/** Rolls to a new value so a replay reads as one continuous climb. */
function Counter({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const decimals = Math.min(2, (String(value).split(".")[1] ?? "").length);
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, (now - t0) / 900);
      const v = start + (value - start) * (1 - (1 - k) ** 3);
      from.current = k < 1 ? v : value;
      setShown(k < 1 ? Number(v.toFixed(decimals)) : value);
      if (k < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{formatNumber(shown)}</>;
}

function StepText({ step }: { step: Step }) {
  const kind = KIND[step.kind];
  if (step.kind === "start") {
    return (
      <>
        <Badge>{kind.label}</Badge>
        <p className="mt-3 max-w-[26ch] text-xl font-medium leading-snug tracking-tight">
          {step.rules.length === 1 ? "It starts with one rule" : `It starts with ${step.rules.length} rules`}
        </p>
        <p className="mt-2.5 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">
          At each review it may put one change to its own method on trial. The change stays only if
          the numbers improve.
        </p>
      </>
    );
  }
  const before = readReplaced(step.replaced);
  return (
    <>
      <div className="flex items-center gap-2.5">
        <Badge variant={kind.badge}>{kind.label}</Badge>
        <span className="text-xs text-muted-foreground">{formatDay(step.date)}</span>
      </div>
      <p
        className={cn(
          "mt-3 line-clamp-4 max-w-[34ch] text-xl font-medium leading-snug tracking-tight",
          step.kind === "reverted" && "text-muted-foreground line-through decoration-destructive/70 decoration-[1.5px]",
        )}
      >
        {step.rule}
      </p>
      {(before.rule || before.habit) && (
        <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
          {step.kind === "reverted" ? "Back to: " : "Before: "}
          {before.rule || before.habit}
        </p>
      )}
      {step.note && <p className="mt-3 line-clamp-4 max-w-[52ch] text-sm leading-relaxed">{step.note}</p>}
    </>
  );
}

function Rules({ step, latest }: { step: Step; latest: boolean }) {
  const isNew = (r: string) => step.kind === "kept" && sameRule(r, step.rule);
  return (
    <section>
      <SectionTitle aside={!latest && step.date && `As of ${formatDay(step.date)}`}>
        {latest ? "Rules it follows now" : "Rules it followed then"}
      </SectionTitle>
      <ol className="grid grid-cols-2 gap-x-8 lg:grid-cols-3">
        {step.rules.map((r, i) => (
          <li
            key={r}
            className={cn(
              "rule-in flex gap-3.5 border-t py-2.5 text-sm leading-relaxed transition-colors duration-700",
              isNew(r) ? "border-hot" : "border-border",
            )}
          >
            <span className={cn("w-3 shrink-0 tabular-nums", isNew(r) ? "text-hot" : "text-muted-foreground")}>
              {i + 1}
            </span>
            <p className="min-w-0">{r}</p>
          </li>
        ))}
        {step.kind === "trial" && (
          <li
            key="trial"
            className="rule-in flex gap-3.5 border-t border-dashed border-hot/70 py-2.5 text-sm leading-relaxed"
          >
            <span className="w-3 shrink-0 text-hot">?</span>
            <p className="min-w-0 text-muted-foreground">{step.rule}</p>
          </li>
        )}
      </ol>
    </section>
  );
}

function History({ list }: { list: MethodChange[] }) {
  return (
    <section>
      <SectionTitle>Every change</SectionTitle>
      <ol>
        {list.map((h, i) => (
          <li key={i} className="flex items-start gap-5 border-t border-border py-2.5 text-sm leading-relaxed">
            <span className="w-12 shrink-0 text-xs leading-[1.6rem] text-muted-foreground">
              {formatDay(h.date)}
            </span>
            <span className="w-28 shrink-0">
              <Badge variant={KIND[h.outcome].badge}>{KIND[h.outcome].label}</Badge>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{h.rule}</p>
              {h.evidence && <p className="mt-0.5 max-w-[80ch] text-muted-foreground">{h.evidence}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
