import type { Experiment, OwnerSnapshot } from "@shared/types";

const DAY = 86_400_000;

/** "2026-12-14" → "Dec 14". Anything that is not a plain date is shown as is. */
export function formatDay(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m) return date;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

export function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return rtf.format(-Math.round(diff / 60_000), "minute");
  if (diff < DAY) return rtf.format(-Math.round(diff / 3_600_000), "hour");
  if (diff < 30 * DAY) return rtf.format(-Math.round(diff / DAY), "day");
  return new Date(ms).toLocaleDateString("en", { month: "short", day: "numeric" });
}

export function formatNextRun(ms: number): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false });
  const today = new Date().toDateString() === d.toDateString();
  return `${today ? "Today" : "Tomorrow"} ${time}`;
}

export function formatNumber(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 10_000) return `${(v / 1_000).toFixed(1)}k`;
  return v.toLocaleString("en", { maximumFractionDigits: 2 });
}

export function shortPath(p: string): string {
  return p.replace(/^\/Users\/[^/]+/, "~");
}

export const isWaiting = (i: { decision: string }) => !i.decision.trim();

export function waitingCount(o: OwnerSnapshot): number {
  return o.inbox.filter(isWaiting).length;
}

export function countBy(list: Experiment[]) {
  const n = { running: 0, won: 0, lost: 0, inconclusive: 0 };
  for (const e of list) n[e.status]++;
  return n;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
