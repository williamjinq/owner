import type {
  Autonomy,
  Experiment,
  ExperimentStatus,
  FollowUp,
  InboxItem,
  Method,
  MethodChange,
  MethodTrial,
  MetricPoint,
  OwnerStatus,
  RunRecord,
} from "../../shared/types.ts";
import { parseFrontMatter } from "./frontmatter.ts";
import { body, headings, indentOf, listItems, readFields, scan, section } from "./markdown.ts";
import type { Fields, Line } from "./markdown.ts";

const DATE = /\d{4}-\d{2}-\d{2}/;

export const STATUSES: readonly OwnerStatus[] = ["onboarding", "active", "paused"];
export const AUTONOMIES: readonly Autonomy[] = ["draft", "ask", "auto"];

// ---- GOAL.md

export interface Goal {
  name: string;
  status: OwnerStatus;
  autonomy: Autonomy;
  maxRunsPerDay: number;
  repos: string[];
  goal: string;
  northStar: string;
  problems: string[];
}

const NORTH_STAR_PLACEHOLDER = "Metric, source, baseline (with date), target (with date).";

export function parseGoal(source: string, homeDir = ""): Goal {
  const { data, body: text, problem } = parseFrontMatter(source);
  const problems = problem ? [problem] : [];
  const one = (key: string) => {
    const value = data[key];
    return (Array.isArray(value) ? value[0] ?? "" : value ?? "").trim();
  };
  const choice = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
    const value = one(key).toLowerCase();
    const match = allowed.find((a) => a === value);
    if (!match && !problem) {
      problems.push(
        value
          ? `GOAL.md has an unknown ${key} "${value}". Use ${allowed.join(", ")}.`
          : `GOAL.md does not set ${key}.`,
      );
    }
    return match ?? fallback;
  };

  // Without a readable status, assume the most careful one: nothing runs.
  const status = choice("status", STATUSES, "onboarding");
  const autonomy = choice("autonomy", AUTONOMIES, "ask");
  let maxRunsPerDay = 3;
  const max = one("max_runs_per_day");
  if (/^\d+$/.test(max)) maxRunsPerDay = Number(max);
  else if (max) problems.push(`GOAL.md has a max_runs_per_day that is not a number: "${max}".`);

  const repos: string[] = [];
  const listed = data.repos ?? [];
  for (const entry of Array.isArray(listed) ? listed : [listed]) {
    const repo = homeDir && /^~(?=\/|$)/.test(entry) ? homeDir + entry.slice(1) : entry;
    if (repo.startsWith("/")) repos.push(repo);
    else if (repo) problems.push(`GOAL.md lists a repo that is not an absolute path: "${repo}".`);
  }

  const lines = scan(text);
  const goalLines =
    section(lines, /^goal$/i, true) ?? lines.slice(0, headings(lines)[0]?.index ?? lines.length);
  const northStar = body(section(lines, /^north[\s-]*star/i) ?? []);
  return {
    name: one("name"),
    status,
    autonomy,
    maxRunsPerDay,
    repos,
    goal: body(goalLines),
    northStar: northStar === NORTH_STAR_PLACEHOLDER ? "" : northStar,
    problems,
  };
}

// ---- Entries under headings (INBOX.md, EXPERIMENTS.md)

interface Entry {
  heading: string;
  /** Index of the first line after the heading. */
  first: number;
  lines: Line[];
  fields: Fields;
}

/** Entries are normally `##`, but may sit one level down under group headings. */
function readEntries(lines: Line[], labels: Record<string, string>): Entry[] {
  const all = headings(lines);
  const hasFields = (level: number) =>
    all.some((h, i) => {
      if (h.level !== level) return false;
      return readFields(lines.slice(h.index + 1, all[i + 1]?.index), labels).hits.size > 0;
    });
  const level = !hasFields(2) && hasFields(3) ? 3 : 2;
  return all.flatMap((h, i) => {
    if (h.level !== level) return [];
    const end = all.slice(i + 1).find((next) => next.level <= level)?.index ?? lines.length;
    const own = lines.slice(h.index + 1, end);
    return [{ heading: h.text, first: h.index + 1, lines: own, fields: readFields(own, labels) }];
  });
}

const INBOX_LABELS = {
  kind: "kind",
  type: "kind",
  details: "details",
  detail: "details",
  decision: "decision",
  handled: "handled",
};

export interface InboxEntry extends Entry {
  item: InboxItem;
}

/** File order, with positions, for edits. */
export function readInbox(lines: Line[]): InboxEntry[] {
  const seen = new Map<string, number>();
  const entries: InboxEntry[] = [];
  for (const entry of readEntries(lines, INBOX_LABELS)) {
    const dated = /^\[?(\d{4}-\d{2}-\d{2})\]?[\s:—–-]*(.*)$/s.exec(entry.heading);
    if (!dated && entry.fields.hits.size === 0) continue;
    const n = (seen.get(entry.heading) ?? 0) + 1;
    seen.set(entry.heading, n);
    const kind = /approval|question|blocker/i.exec(entry.fields.get("kind"))?.[0].toLowerCase();
    entries.push({
      ...entry,
      item: {
        id: `${entry.heading}#${n}`,
        date: dated?.[1] ?? "",
        title: (dated ? dated[2] : entry.heading) || "Untitled",
        kind: (kind as InboxItem["kind"] | undefined) ?? "question",
        details: [entry.fields.prelude, entry.fields.get("details")].filter(Boolean).join("\n\n"),
        decision: entry.fields.get("decision"),
        handled: entry.fields.get("handled"),
      },
    });
  }
  return entries;
}

export function parseInbox(source: string): InboxItem[] {
  const items = readInbox(scan(source)).map((e, order) => ({ item: e.item, order }));
  items.sort(
    (a, b) =>
      Number(a.item.decision !== "") - Number(b.item.decision !== "") ||
      b.item.date.localeCompare(a.item.date) ||
      b.order - a.order,
  );
  return items.map((i) => i.item);
}

const EXPERIMENT_LABELS = {
  status: "status",
  hypothesis: "hypothesis",
  change: "change",
  "metric and predicted move": "prediction",
  "metric and prediction": "prediction",
  "predicted move": "prediction",
  prediction: "prediction",
  metric: "prediction",
  shipped: "shipped",
  "check on": "checkOn",
  "check date": "checkOn",
  result: "result",
};
const EXPERIMENT_STATUS =
  /^(.*?)\s*(?:[([]\s*(?:status:?\s*)?(running|won|lost|inconclusive)\b[^)\]]*[)\]]|(?:\s--?|[—–:])\s*(?:status:?\s*)?[*_]*(running|won|lost|inconclusive)[*_]*(?:\s*[(,].*)?)\s*\.?$/is;

export function parseExperiments(source: string): { experiments: Experiment[]; problems: string[] } {
  const experiments: Experiment[] = [];
  const problems: string[] = [];
  for (const { heading, fields } of readEntries(scan(source), EXPERIMENT_LABELS)) {
    const m = EXPERIMENT_STATUS.exec(heading);
    if (!m && fields.hits.size === 0) continue;
    const name = (m?.[1] || heading).trim();
    const status = m?.[2] ?? m?.[3] ?? /running|won|lost|inconclusive/i.exec(fields.get("status"))?.[0];
    if (!status) problems.push(`The experiment "${name}" has no clear status, so it is shown as running.`);
    experiments.push({
      name,
      status: (status?.toLowerCase() as ExperimentStatus | undefined) ?? "running",
      hypothesis: fields.get("hypothesis"),
      change: fields.get("change"),
      prediction: fields.get("prediction"),
      shipped: fields.get("shipped"),
      checkOn: fields.get("checkOn"),
      result: fields.get("result"),
    });
  }
  return { experiments, problems };
}

// ---- METHOD.md

const TRIAL_LABELS = {
  "new rule": "rule",
  rule: "rule",
  replaces: "replaces",
  "old rule": "replaces",
  why: "why",
  reason: "why",
  "measure, and its value now": "measure",
  "measure and its value now": "measure",
  measure: "measure",
  "started / check on": "dates",
  "started/check on": "dates",
  started: "started",
  "check on": "checkOn",
  "check date": "checkOn",
};
const HISTORY_LABELS = {
  replaced: "replaced",
  replaces: "replaced",
  "old rule": "replaced",
  evidence: "evidence",
  why: "evidence",
  reason: "evidence",
};
// "None." and friends, but not a rule that happens to start with "Nothing".
const NONE =
  /^[\s*_(-]*(none|nothing|n\/a|no (active )?trials?)(\s+(yet|running|active|right now|currently|so far))*\s*([.,;:)*_—–-]|$)/i;

function parseTrial(lines: Line[]): MethodTrial | null {
  const fields = readFields(lines, TRIAL_LABELS);
  const rule = fields.get("rule") || fields.prelude;
  if (!rule || NONE.test(rule)) return null;
  return {
    rule,
    replaces: fields.get("replaces"),
    why: fields.get("why"),
    measure: fields.get("measure"),
    dates: fields.get("dates") || [fields.get("started"), fields.get("checkOn")].filter(Boolean).join(" / "),
  };
}

const SEPARATORS = /^[\s:;,.|·—–-]+|[\s:;,|·—–-]+$/g;

function parseChange(text: string, details: Fields): MethodChange {
  const flat = text.replace(/\*\*|__/g, "").replace(/\s*\|\s*/g, " | ").trim();
  const date = DATE.exec(flat)?.[0] ?? "";
  const word = /\bnot kept\b|\b(kept|reverted|extended)\b/i.exec(flat)?.[0].toLowerCase();
  const outcome = word === "not kept" ? "reverted" : ((word as MethodChange["outcome"] | undefined) ?? "unknown");
  // Drop the date and an outcome at the start; the rest is the rule.
  const rule = flat
    .replace(date, "")
    .replace(/\(\s*\)/, "")
    .replace(SEPARATORS, "")
    .replace(/^(?:not kept|kept|reverted|extended)\s*[:,|—–-]\s*/i, "")
    .replace(SEPARATORS, "");
  return {
    date,
    outcome,
    rule,
    replaced: details.get("replaced"),
    evidence: details.get("evidence"),
  };
}

function parseHistory(lines: Line[]): MethodChange[] {
  const entries: { text: string; rest: Line[] }[] = [];
  let base: number | null = null;
  for (const line of lines) {
    if (line.comment) continue;
    const text = line.text.trim();
    const known = readFields([line], HISTORY_LABELS).hits.size > 0;
    const bullet = /^\s*[-*+]\s+(.*)$/s.exec(line.text);
    const heading = /^#{3,6}\s+(.*)$/s.exec(line.text);
    const bare = /^(?:\|.*)?\**\d{4}-\d{2}-\d{2}/s.test(line.text);
    if (!line.code && !known && (heading || bare || bullet)) {
      const indent = indentOf(line.text);
      if (heading || bare || indent <= (base ??= indent) + 1) {
        entries.push({ text: heading?.[1] ?? bullet?.[1] ?? text, rest: [] });
        continue;
      }
    }
    entries.at(-1)?.rest.push(line);
  }

  const changes = entries.flatMap(({ text, rest }) => {
    const details = readFields(rest, HISTORY_LABELS);
    const full = `${text} ${details.prelude.replace(/\s+/g, " ")}`.trim();
    if (NONE.test(full)) return [];
    const change = parseChange(full, details);
    return change.rule ? [change] : [];
  });
  // Files may run in either direction. Undated entries stay by their neighbour.
  let last = "";
  const keyed = changes.map((change) => ({ change, key: (last = change.date || last) }));
  if (keyed.length && keyed[0].key <= keyed[keyed.length - 1].key) keyed.reverse();
  return keyed.sort((a, b) => b.key.localeCompare(a.key)).map((k) => k.change);
}

export function parseMethod(source: string): Method {
  const lines = scan(source);
  return {
    rules: listItems(section(lines, /^rules\b/i) ?? []),
    trial: parseTrial(section(lines, /^(on )?trial\b/i) ?? []),
    history: parseHistory(section(lines, /^history\b/i) ?? []),
  };
}

// ---- SCHEDULE.md

export function parseSchedule(source: string): { nextReview: string; followUps: FollowUp[] } {
  const lines = scan(source);
  const followLines = section(lines, /^(dated )?follow[\s-]*ups?\b/i);
  let nextReview = "";
  for (const line of lines) {
    if (nextReview || line.code || followLines?.includes(line) || !/review/i.test(line.text)) continue;
    nextReview =
      /next[^:]*:\s*\**(\d{4}-\d{2}-\d{2})/i.exec(line.text)?.[1] ??
      line.text.match(/\d{4}-\d{2}-\d{2}/g)?.at(-1) ??
      "";
  }
  const items = followLines
    ? listItems(followLines)
    : listItems(lines).filter((i) => /^\**\d{4}-\d{2}-\d{2}/.test(i) && !/^\S+\s*review/i.test(i));
  const followUps = items
    .filter((i) => !/^\[x\]/i.test(i) && !NONE.test(i))
    .map((i) => {
      const text = i.replace(/^\[\s?\]\s*/, "");
      const date = DATE.exec(text)?.[0] ?? "";
      const leading = /^\**\d{4}-\d{2}-\d{2}\**[\s:—–-]*(?:\*\*)?\s*/;
      return { date, note: text.replace(leading, "") };
    })
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  return { nextReview, followUps };
}

// ---- Logs

function parseLog<T>(
  source: string,
  file: string,
  read: (row: Record<string, unknown>) => T | null,
): { rows: T[]; problems: string[] } {
  const rows: T[] = [];
  const bad: number[] = [];
  source
    .replace(/^\uFEFF/, "")
    .split("\n")
    .forEach((line, i) => {
      if (line.trim() === "") return;
      let row: T | null = null;
      try {
        const value: unknown = JSON.parse(line);
        if (value && typeof value === "object" && !Array.isArray(value)) row = read(value as Record<string, unknown>);
      } catch {
        // Counted below.
      }
      if (row) rows.push(row);
      else bad.push(i + 1);
    });
  if (!bad.length) return { rows, problems: [] };
  const shown = bad.slice(0, 5).join(", ") + (bad.length > 5 ? ", …" : "");
  const what = bad.length === 1 ? `line ${shown} could not be read` : `${bad.length} lines could not be read (${shown})`;
  return { rows, problems: [`${file}: ${what}.`] };
}

function toNumber(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function toTime(value: unknown): number | null {
  const n = toNumber(value);
  // Agents sometimes write seconds. 1e11 ms is 1973, so nothing real is below it.
  if (n !== null) return n > 0 ? (n < 1e11 ? n * 1000 : n) : null;
  const parsed = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(parsed) ? null : parsed;
}

const toText = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : JSON.stringify(value));

/** Oldest first. */
export function parseMetrics(source: string): { metrics: MetricPoint[]; problems: string[] } {
  const { rows, problems } = parseLog(source, "metrics.jsonl", (row) => {
    const ts = toTime(row.ts);
    const value = toNumber(row.value);
    const name = toText(row.name).trim();
    return ts !== null && value !== null && name ? { ts, name, value } : null;
  });
  return { metrics: rows.sort((a, b) => a.ts - b.ts), problems };
}

/** Newest first. */
export function parseRuns(source: string): { runs: RunRecord[]; problems: string[] } {
  const { rows, problems } = parseLog(source, "runs.jsonl", (row) => {
    const ts = toTime(row.ts);
    if (ts === null) return null;
    return {
      ts,
      kind: toText(row.kind) || "work",
      summary: toText(row.summary),
      progressed: row.progressed === true || row.progressed === "true",
      next: toText(row.next),
    };
  });
  return { runs: rows.reverse().sort((a, b) => b.ts - a.ts), problems };
}
