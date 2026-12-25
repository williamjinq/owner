// The contract between the main process (reads and writes owner homes) and the
// window. Every value here is derived from the plain files in a home; the app
// keeps nothing about an owner except how to run it (RunnerSettings).

export type OwnerStatus = "onboarding" | "active" | "paused";
export type Autonomy = "draft" | "ask" | "auto";
export type RunKind = "work" | "review" | "followup" | "inbox" | "onboard";
export const RUNTIMES = ["claude", "codex", "opencode"] as const;
export type Runtime = (typeof RUNTIMES)[number];

export interface MetricPoint {
  ts: number;
  name: string;
  value: number;
}

export interface RunRecord {
  ts: number;
  kind: string;
  summary: string;
  progressed: boolean;
  next: string;
}

export interface InboxItem {
  /** Stable within one version of the file: heading text + "#" + occurrence. */
  id: string;
  /** YYYY-MM-DD, or "" when the heading has no date. */
  date: string;
  title: string;
  kind: "approval" | "question" | "blocker";
  /** Markdown. */
  details: string;
  /** "" while the human has not decided. */
  decision: string;
  /** "" until the owner has acted on the decision. */
  handled: string;
}

export type ExperimentStatus = "running" | "won" | "lost" | "inconclusive";

export interface Experiment {
  name: string;
  status: ExperimentStatus;
  hypothesis: string;
  change: string;
  /** "Metric and predicted move" */
  prediction: string;
  shipped: string;
  checkOn: string;
  result: string;
}

export interface MethodTrial {
  rule: string;
  replaces: string;
  why: string;
  measure: string;
  /** "Started / check on" as written. */
  dates: string;
}

export interface MethodChange {
  /** YYYY-MM-DD or "". */
  date: string;
  outcome: "kept" | "reverted" | "extended" | "unknown";
  rule: string;
  replaced: string;
  evidence: string;
}

export interface Method {
  rules: string[];
  trial: MethodTrial | null;
  /** Newest first. */
  history: MethodChange[];
}

export interface FollowUp {
  date: string;
  note: string;
}

export type Access = "full" | "limited";

/** How this app runs an owner. Stored in the app's settings, not in the home. */
export interface RunnerSettings {
  runtime: Runtime;
  /** "full" (the default) runs any command with no sandbox and no approval
   *  prompts. "limited" keeps the agent's own limits. */
  access: Access;
  /** For limited access: extra Claude Code tool rules, e.g. "Bash(git *)". Ignored by the others. */
  allowedTools: string[];
  /** Local "HH:MM" for one run a day, or null when not scheduled. */
  dailyAt: string | null;
}

export interface OwnerSnapshot {
  /** Absolute home path; also the owner's id. */
  home: string;
  name: string;
  status: OwnerStatus;
  autonomy: Autonomy;
  maxRunsPerDay: number;
  repos: string[];
  /** Body of the "# Goal" section before its first subsection, or "". */
  goal: string;
  /** Body of "## North-star metric". */
  northStar: string;
  metrics: MetricPoint[];
  /** Newest first. */
  runs: RunRecord[];
  runsToday: number;
  /** Undecided first, then newest first. */
  inbox: InboxItem[];
  /** File order. */
  experiments: Experiment[];
  method: Method;
  nextReview: string;
  followUps: FollowUp[];
  /** A run holds the home's lock, or this app started one. */
  running: boolean;
  /** Epoch ms of the next scheduled run, or null. */
  nextRunAt: number | null;
  runner: RunnerSettings;
  /** True for a bundled example, which is labelled as sample data. */
  example: boolean;
  /** Problems reading the home, in plain words. The rest is still usable. */
  problems: string[];
}

export interface RunLogLine {
  kind: "text" | "tool" | "error" | "info";
  text: string;
}

export interface RunState {
  home: string;
  kind: RunKind | "auto";
  startedAt: number;
  endedAt: number | null;
  /** null while running or when the run was stopped. */
  exitCode: number | null;
  lines: RunLogLine[];
}

export interface AppInfo {
  runtimes: Record<Runtime, { installed: boolean; skillInstalled: boolean }>;
  defaultRoot: string;
}

/** Markdown files the window may read and edit. */
export const MEMORY_FILES = [
  "GOAL.md",
  "PLAYBOOK.md",
  "METHOD.md",
  "BACKLOG.md",
  "EXPERIMENTS.md",
  "FEEDBACK.md",
  "SCHEDULE.md",
] as const;
export type MemoryFile = (typeof MEMORY_FILES)[number];

export interface OwnerApi {
  info(): Promise<AppInfo>;
  list(): Promise<OwnerSnapshot[]>;
  /** Scaffold a home from the skill's templates. Returns its path. */
  create(input: { name: string; goal: string; repos: string[]; runtime: Runtime }): Promise<string>;
  /** Folder picker; adds an existing home. null when cancelled. */
  addExisting(): Promise<string | null>;
  /** Copy the bundled examples into app data and list them. */
  openExamples(): Promise<string[]>;
  /** Forget a home and remove its schedule. Never deletes files. */
  remove(home: string): Promise<void>;
  pickFolder(): Promise<string | null>;
  /** Writes the Decision field. Fails if the item changed or was decided. */
  decide(home: string, itemId: string, decision: string): Promise<void>;
  /** Appends dated guidance to FEEDBACK.md. */
  addFeedback(home: string, text: string): Promise<void>;
  setGoalSetting(
    home: string,
    patch: { status?: OwnerStatus; autonomy?: Autonomy; maxRunsPerDay?: number },
  ): Promise<void>;
  setRunner(home: string, patch: Partial<RunnerSettings>): Promise<void>;
  readFile(home: string, file: MemoryFile): Promise<string>;
  /** `before` is the text the edit started from; fails if the file moved on. */
  writeFile(home: string, file: MemoryFile, text: string, before: string): Promise<void>;
  installSkill(runtime: Runtime): Promise<void>;
  run(home: string, kind: RunKind | "auto"): Promise<void>;
  stop(home: string): Promise<void>;
  lastRun(home: string): Promise<RunState | null>;
  /** Onboarding needs a conversation: opens the agent in Terminal. */
  onboardInTerminal(home: string): Promise<void>;
  reveal(home: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  /** Any home changed on disk or in settings: call list() again. */
  onChange(cb: () => void): () => void;
  onRun(cb: (state: RunState) => void): () => void;
}
