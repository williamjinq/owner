import path from "node:path";
import { MEMORY_FILES } from "../../shared/types.ts";
import type { Autonomy, MemoryFile, OwnerStatus } from "../../shared/types.ts";
import { editFile, isDirectory, readText, writeAtomic } from "./files.ts";
import { setFrontMatterValue } from "./frontmatter.ts";
import { scan } from "./markdown.ts";
import { AUTONOMIES, readInbox, STATUSES } from "./parse.ts";

const eolOf = (text: string) => (text.includes("\r\n") ? "\r\n" : "\n");

export function localDate(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * User text as lines that cannot open a comment or leave a code block open,
 * either of which would swallow whatever follows in the file.
 */
export function safeLines(text: string): string[] {
  const lines = text
    .replace(/\r\n?|[\u2028\u2029\u0085\v\f]/g, "\n")
    .replaceAll("\0", "")
    .replaceAll("<!--", "&lt;!--")
    .trim()
    .split("\n")
    .map((l) => l.trimEnd());
  let fence = "";
  for (const line of lines) {
    const m = /^\s*(?:[-*+]\s+)?(`{3,}|~{3,})([^`]*)$/.exec(line);
    if (!m) continue;
    if (!fence) fence = m[1];
    else if (m[1][0] === fence[0] && m[1].length >= fence.length && line.trim() === m[1]) fence = "";
  }
  if (fence) lines.push(fence);
  return lines;
}

/** Text placed after `- Label:`; later lines are indented to stay inside it. */
function asValue(text: string, indent: number, eol: string): string {
  const pad = " ".repeat(indent + 2);
  const lines = safeLines(text);
  // A code block has to start on its own line to be one.
  const startsBlock = /^(?:[-*+]\s+)?(`{3,}|~{3,})/.test(lines[0]);
  const rest = (startsBlock ? lines : lines.slice(1)).map((l) => (l ? pad + l : ""));
  return [startsBlock ? "" : ` ${lines[0]}`, ...rest].join(eol);
}

export function applyDecision(source: string, itemId: string, decision: string): string {
  if (!decision.trim()) throw new Error("Write a decision first.");
  const lines = scan(source);
  const entries = readInbox(lines);
  const entry = entries.find((e) => e.item.id === itemId);
  if (!entry) throw new Error("This item is no longer in the inbox. The owner may have changed it.");
  if (entry.item.decision) throw new Error("This item already has a decision.");
  if (entry.item.handled) throw new Error("The owner has already closed this item.");

  const eol = eolOf(source);
  const field = entry.fields.hits.get("decision")?.[0];
  let result: string;
  if (field) {
    if (field.valueAt < 0) throw new Error("The Decision line in INBOX.md could not be edited. Open the file instead.");
    const at = lines[entry.first + field.line].start + field.valueAt;
    result = source.slice(0, at) + asValue(decision, field.indent, eol) + source.slice(at);
  } else {
    // The owner left the field out: add it after the item's last line of text.
    let last = entry.lines.length;
    while (last > 0 && entry.lines[last - 1].raw.trim() === "") last--;
    const handled = entry.fields.hits.get("handled")?.[0].line;
    const next = lines[entry.first + (handled ?? last)];
    const at = next ? next.start : source.length;
    const lead = at > 0 && source[at - 1] !== "\n" ? eol : "";
    result = `${source.slice(0, at)}${lead}- Decision:${asValue(decision, 0, eol)}${eol}${source.slice(at)}`;
  }

  // Last line of defence: the edit must fill this item and touch no other.
  const after = readInbox(scan(result));
  const same =
    after.length === entries.length &&
    after.every((e, i) =>
      e.item.id === itemId
        ? e.item.decision !== "" && e.item.handled === ""
        : JSON.stringify(e.item) === JSON.stringify(entries[i].item),
    );
  if (!same) throw new Error("This decision could not be saved safely. Try plainer text, or edit INBOX.md.");
  return result;
}

export function appendFeedback(source: string | null, text: string, date = localDate()): string {
  if (!text.trim()) throw new Error("Write some feedback first.");
  const base = source?.trim() ? source : "# Feedback\n\nStanding guidance from the human, newest last.\n";
  const eol = eolOf(base);
  const lastLine = base.trimEnd().split("\n").at(-1) ?? "";
  const inList = /^(\s*[-*+]\s|\s+\S)/.test(lastLine);
  let gap = base.endsWith("\n") ? "" : eol;
  if (!inList && !/\n\r?\n$/.test(base + gap)) gap += eol;
  return `${base}${gap}- ${date}:${asValue(text, 0, eol)}${eol}`;
}

export interface GoalPatch {
  status?: OwnerStatus;
  autonomy?: Autonomy;
  maxRunsPerDay?: number;
}

export function applyGoalPatch(source: string, patch: GoalPatch): string {
  let text = source;
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) throw new Error("That is not a valid status.");
    text = setFrontMatterValue(text, "status", patch.status);
  }
  if (patch.autonomy !== undefined) {
    if (!AUTONOMIES.includes(patch.autonomy)) throw new Error("That is not a valid autonomy level.");
    text = setFrontMatterValue(text, "autonomy", patch.autonomy);
  }
  if (patch.maxRunsPerDay !== undefined) {
    const max = patch.maxRunsPerDay;
    if (!Number.isInteger(max) || max < 1 || max > 100) {
      throw new Error("Runs per day must be a whole number from 1 to 100.");
    }
    text = setFrontMatterValue(text, "max_runs_per_day", String(max));
  }
  return text;
}

export function decide(home: string, itemId: string, decision: string): void {
  editFile(path.join(home, "INBOX.md"), (text) => applyDecision(text ?? "", itemId, decision));
}

export function addFeedback(home: string, text: string): void {
  requireFolder(home);
  editFile(path.join(home, "FEEDBACK.md"), (current) => appendFeedback(current, text));
}

export function setGoalSetting(home: string, patch: GoalPatch): void {
  editFile(path.join(home, "GOAL.md"), (text) => {
    if (text === null) throw new Error("GOAL.md is missing from this owner's folder.");
    return applyGoalPatch(text, patch);
  });
}

function requireFolder(home: string): void {
  if (!isDirectory(home)) throw new Error("This owner's folder is missing.");
}

function memoryPath(home: string, file: MemoryFile): string {
  if (!MEMORY_FILES.includes(file)) throw new Error("That file can't be opened here.");
  requireFolder(home);
  return path.join(home, file);
}

/** A missing file reads as empty, so it can be created by saving it. */
export function readMemory(home: string, file: MemoryFile): string {
  return readText(memoryPath(home, file)) ?? "";
}

export function writeMemory(home: string, file: MemoryFile, text: string, before: string): void {
  const target = memoryPath(home, file);
  if (before.includes("\uFFFD")) {
    throw new Error(`${file} is not plain UTF-8 text, so it can't be edited here without damage.`);
  }
  if (!writeAtomic(target, text, () => (readText(target) ?? "") === before)) {
    throw new Error(`${file} changed on disk while you were editing. Reload it, then make your change again.`);
  }
}
