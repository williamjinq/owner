import type { Experiment, Method, MetricPoint } from "@shared/types";

export type StepKind = "start" | "kept" | "reverted" | "extended" | "unknown" | "trial";

/** One moment in the life of an owner's method. */
export interface Step {
  kind: StepKind;
  date: string;
  rule: string;
  replaced: string;
  note: string;
  /** The rules in force right after this step. */
  rules: string[];
}

export const sameRule = (a: string, b: string) => normal(a) === normal(b);
const normal = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** "No written rule. I wrote down my first guess." names a habit, not a rule. */
export function readReplaced(text: string): { rule: string; habit: string } {
  const s = text.trim();
  if (!s || /^(none|nothing|n\/a|new rule)\b/i.test(s)) return { rule: "", habit: "" };
  const m = /^no [a-z ]*rule[.:,]?\s*/i.exec(s);
  return m ? { rule: "", habit: s.slice(m[0].length) } : { rule: s, habit: "" };
}

/** Oldest first. METHOD.md holds only today's rules, so earlier sets are found
 *  by undoing each kept change, newest to oldest. */
export function methodSteps({ rules, trial, history }: Method): Step[] {
  const steps: Step[] = [];
  let now = [...rules];
  for (const h of history) {
    steps.unshift({
      kind: h.outcome,
      date: h.date,
      rule: h.rule,
      replaced: h.replaced,
      note: h.evidence,
      rules: now,
    });
    if (h.outcome !== "kept") continue;
    const before = readReplaced(h.replaced).rule;
    now = now.flatMap((r) => (sameRule(r, h.rule) ? (before ? [before] : []) : [r]));
  }
  steps.unshift({ kind: "start", date: "", rule: "", replaced: "", note: "", rules: now });
  if (trial) {
    steps.push({
      kind: "trial",
      date: /\d{4}-\d{2}-\d{2}/.exec(trial.dates)?.[0] ?? "",
      rule: trial.rule,
      replaced: trial.replaces,
      note: [trial.why, trial.measure && `Judged by: ${trial.measure}`].filter(Boolean).join(" "),
      rules,
    });
  }
  return steps;
}

/** The spiral has room for this many changes. */
const MAX_CHANGES = 14;

export function recentSteps(all: Step[]): Step[] {
  const extra = all.length - 1 - MAX_CHANGES;
  return extra > 0 ? [{ ...all[extra], kind: "start" }, ...all.slice(extra + 1)] : all;
}

/** Decided bets by a date; inconclusive ones say nothing about the prediction. */
export function predictionsBy(experiments: Experiment[], date: string) {
  const due = experiments.filter(
    (e) => (e.status === "won" || e.status === "lost") && e.checkOn && e.checkOn.slice(0, 10) <= date,
  );
  return { right: due.filter((e) => e.status === "won").length, of: due.length };
}

/** The last reading on or before a date (local time), or null. */
export function metricBy(points: MetricPoint[], date: string): number | null {
  const [y, m, d] = date.split("-").map(Number);
  const end = new Date(y, m - 1, d + 1).getTime();
  return points.filter((p) => p.ts < end).sort((a, b) => a.ts - b.ts).at(-1)?.value ?? null;
}

/** Metrics grouped by name; the one GOAL.md names comes first. */
export function metricSeries(points: MetricPoint[], northStar: string): [string, MetricPoint[]][] {
  const by = new Map<string, MetricPoint[]>();
  for (const p of points) by.set(p.name, [...(by.get(p.name) ?? []), p]);
  const goal = normal(northStar);
  const named = (name: string) => Number(goal.includes(normal(name)));
  return [...by.entries()].sort(([a], [b]) => named(b) - named(a));
}
