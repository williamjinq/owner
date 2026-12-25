import fs from "node:fs";
import path from "node:path";
import type { OwnerSnapshot, RunnerSettings } from "../../shared/types.ts";
import { localDate, safeLines } from "./edit.ts";
import { isDirectory, readText, writeAtomic } from "./files.ts";
import { scalar, setFrontMatterValue } from "./frontmatter.ts";
import { lockState } from "./lock.ts";
import { headings, scan } from "./markdown.ts";
import { parseExperiments, parseGoal, parseInbox, parseMethod, parseMetrics, parseRuns, parseSchedule } from "./parse.ts";
import { nextRunAt } from "./schedule.ts";

export function isHome(dir: string): boolean {
  return fs.existsSync(path.join(dir, "GOAL.md"));
}

/** ASCII only, since the slug also ends up in git branch names. */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 48)
    .replace(/^-+|-+$/g, "");
  return slug || "owner";
}

export interface NewOwner {
  name: string;
  goal: string;
  repos: string[];
}

export function createHome(root: string, templates: string, input: NewOwner): string {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (!name) throw new Error("Give the owner a name.");
  if (!input.goal.trim()) throw new Error("Describe the goal.");
  for (const repo of input.repos) {
    if (!path.isAbsolute(repo) || !isDirectory(repo)) throw new Error(`The folder ${repo} does not exist.`);
  }
  if (!isHome(templates)) throw new Error("This copy of the app is missing the owner templates.");

  fs.mkdirSync(root, { recursive: true });
  const home = makeUniqueDir(root, slugify(name));
  try {
    for (const entry of fs.readdirSync(templates, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name === ".DS_Store") continue;
      fs.copyFileSync(path.join(templates, entry.name), path.join(home, entry.name), fs.constants.COPYFILE_EXCL);
    }
    fs.mkdirSync(path.join(home, "journal"));
    fs.mkdirSync(path.join(home, "scripts"));
    const goalFile = path.join(home, "GOAL.md");
    writeAtomic(goalFile, fillGoal(readText(goalFile) ?? "", { ...input, name }));
  } catch (err) {
    // The folder is new and ours, so there is nothing of the user's in it.
    fs.rmSync(home, { recursive: true, force: true });
    throw err;
  }
  return home;
}

function makeUniqueDir(root: string, slug: string): string {
  for (let n = 1; ; n++) {
    const dir = path.join(root, n === 1 ? slug : `${slug}-${n}`);
    try {
      fs.mkdirSync(dir);
      return dir;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    }
  }
}

export function fillGoal(template: string, input: NewOwner): string {
  let text = setFrontMatterValue(template, "name", scalar(input.name));
  if (input.repos.length) text = setFrontMatterValue(text, "repos", `[${input.repos.map(scalar).join(", ")}]`);
  // A heading in the goal would cut the section short, so keep it as text.
  const goal = safeLines(input.goal)
    .map((l) => l.replace(/^#/, "\\#"))
    .join("\n");
  const lines = scan(text);
  const heading = headings(lines).find((h) => /^goal$/i.test(h.text));
  if (!heading) return `${text.trimEnd()}\n\n# Goal\n\n${goal}\n`;
  const at = lines[heading.index].start + lines[heading.index].raw.length;
  return `${text.slice(0, at)}\n\n${goal}${text.slice(at)}`;
}

export interface SnapshotContext {
  runner: RunnerSettings;
  example: boolean;
  /** This app has a run going for the home. */
  running: boolean;
  homeDir: string;
  now?: Date;
}

/** Everything the window shows about a home. One bad file never hides the rest. */
export function readSnapshot(home: string, context: SnapshotContext): OwnerSnapshot {
  const now = context.now ?? new Date();
  const problems: string[] = [];
  const present = isDirectory(home);
  if (!present) problems.push("This owner's folder is missing. It may have been moved or deleted.");

  const read = <T>(file: string, parse: (text: string) => T, required = true): T => {
    try {
      const text = readText(path.join(home, file));
      if (text === null && required && present) problems.push(`${file} is missing.`);
      if (text !== null) return parse(text);
    } catch {
      problems.push(`${file} could not be read.`);
    }
    return parse("");
  };

  const goal = read("GOAL.md", (text) => parseGoal(text, context.homeDir));
  const inbox = read("INBOX.md", parseInbox);
  const experiments = read("EXPERIMENTS.md", parseExperiments);
  const method = read("METHOD.md", parseMethod);
  const schedule = read("SCHEDULE.md", parseSchedule);
  const metrics = read("metrics.jsonl", parseMetrics, false);
  const runs = read("runs.jsonl", parseRuns, false);
  if (present && fs.existsSync(path.join(home, "GOAL.md"))) problems.push(...goal.problems);
  problems.push(...experiments.problems, ...metrics.problems, ...runs.problems);

  const lock = lockState(home, now.getTime());
  if (lock === "stale" && !context.running) {
    problems.push("An earlier run stopped without finishing. The next run will take over.");
  }
  const { dailyAt } = context.runner;
  const today = localDate(now);
  return {
    home,
    name: goal.name || path.basename(home),
    status: goal.status,
    autonomy: goal.autonomy,
    maxRunsPerDay: goal.maxRunsPerDay,
    repos: goal.repos,
    goal: goal.goal,
    northStar: goal.northStar,
    metrics: metrics.metrics,
    runs: runs.runs,
    runsToday: runs.runs.filter((r) => localDate(new Date(r.ts)) === today).length,
    inbox,
    experiments: experiments.experiments,
    method,
    nextReview: schedule.nextReview,
    followUps: schedule.followUps,
    running: context.running || lock === "held",
    nextRunAt: dailyAt && present && goal.status === "active" ? nextRunAt(dailyAt, now) : null,
    runner: context.runner,
    example: context.example,
    problems,
  };
}
