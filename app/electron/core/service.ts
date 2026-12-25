import fs from "node:fs";
import path from "node:path";
import { RUNTIMES } from "../../shared/types.ts";
import type { AppInfo, MemoryFile, OwnerApi, OwnerSnapshot, RunKind, RunnerSettings, RunState, Runtime } from "../../shared/types.ts";
import * as edit from "./edit.ts";
import { canonical, isDirectory, readText } from "./files.ts";
import { createHome, isHome, readSnapshot } from "./homes.ts";
import type { NewOwner } from "./homes.ts";
import { lockState } from "./lock.ts";
import { parseGoal } from "./parse.ts";
import type { Goal } from "./parse.ts";
import { Runner } from "./runner.ts";
import {
  checkToolRules,
  childEnv,
  copyTree,
  findBinary,
  installSkill,
  interactiveArgs,
  onboardPrompt,
  requireRuntime,
  requireSkill,
  runArgs,
  runtimeEnv,
  runPrompt,
  searchPath,
  skillInstalled,
} from "./runtime.ts";
import { jobLabel, parseTime, Scheduler } from "./schedule.ts";
import type { Exec, Job } from "./schedule.ts";
import { Settings } from "./settings.ts";
import { commandScript, writeCommandFile } from "./terminal.ts";
import { HomeWatcher } from "./watcher.ts";

export interface ServiceOptions {
  userData: string;
  /** The default folder for owners, normally ~/owners. */
  root: string;
  /** Where .claude/skills and .agents/skills live, normally the user's home. */
  skillsHome: string;
  homeDir: string;
  /** Bundled copies of the repo's skills/ and examples/. */
  skillsDir: string;
  examplesDir: string;
  launchAgentsDir: string;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  exec: Exec;
  onChange: () => void;
  onRun: (state: RunState) => void;
}

const KINDS: readonly (RunKind | "auto")[] = ["auto", "work", "review", "followup", "inbox", "onboard"];
const EXAMPLE_REFUSAL = "This is a sample owner, so it can't run. Create your own to run it.";

/** Everything the window can ask for that needs no Electron. */
export class OwnerService
  implements Omit<OwnerApi, "addExisting" | "pickFolder" | "reveal" | "openExternal" | "onChange" | "onRun">
{
  readonly runner: Runner;
  private options: ServiceOptions;
  private settings: Settings;
  private scheduler: Scheduler;
  private watcher: HomeWatcher;
  /** Schedule changes run one at a time: each is several launchctl calls. */
  private scheduling: Promise<unknown> = Promise.resolve();
  /** Schedules macOS refused, so a background refresh doesn't keep retrying. */
  private refused = new Map<string, string>();

  constructor(options: ServiceOptions) {
    this.options = { ...options, userData: canonical(options.userData), root: canonical(options.root) };
    this.settings = new Settings(this.options.userData);
    this.scheduler = new Scheduler({
      launchAgentsDir: options.launchAgentsDir,
      platform: options.platform,
      uid: process.getuid?.() ?? 0,
      exec: options.exec,
    });
    this.runner = new Runner({
      onState: (state) => {
        options.onRun(state);
        if (state.endedAt !== null) this.changed();
      },
      otherRunActive: (home) => this.scheduler.isRunning(home),
    });
    this.watcher = new HomeWatcher(() => this.changed());
  }

  /** Starts watching, and brings schedules up to date with their homes. */
  start(): void {
    this.watcher.sync(this.homes(), this.options.root);
    void this.refreshSchedules();
  }

  close(): void {
    this.watcher.close();
  }

  private changed(): void {
    this.watcher.sync(this.homes(), this.options.root);
    this.options.onChange();
    void this.refreshSchedules();
  }

  // ---- Homes

  /** Samples are copies inside app data, where no real owner lives. */
  private isExample(home: string): boolean {
    return home.startsWith(canonical(this.options.userData) + path.sep);
  }

  homes(): string[] {
    const { homes, removed, runners } = this.settings.data;
    let children: string[] = [];
    try {
      children = fs
        .readdirSync(this.options.root)
        .filter((name) => !name.startsWith("."))
        .map((name) => path.join(this.options.root, name))
        .filter(isHome)
        .map(canonical);
    } catch {
      // The default folder doesn't exist until the first owner does.
    }
    // A scheduled home stays listed even if its folder is gone, so the schedule can be removed.
    const scheduled = Object.keys(runners).filter((home) => runners[home].dailyAt);
    return [...new Set([...homes, ...children.sort(), ...scheduled])].filter((h) => !removed.includes(h));
  }

  isKnown(home: unknown): home is string {
    return typeof home === "string" && this.homes().includes(home);
  }

  private check(home: string): void {
    if (!this.isKnown(home)) throw new Error("This owner is no longer in the app.");
  }

  private runnerSettings(home: string): RunnerSettings {
    return (
      this.settings.data.runners[home] ?? {
        runtime: this.defaultRuntime(),
        access: "full",
        allowedTools: ["Bash(git *)"],
        dailyAt: null,
      }
    );
  }

  private defaultRuntime(): Runtime {
    const dirs = this.searchDirs();
    return RUNTIMES.find((r) => findBinary(r, dirs)) ?? "claude";
  }

  private searchDirs(): string[] {
    return searchPath(this.options.homeDir, this.options.env.PATH);
  }

  private goal(home: string): Goal {
    const text = readText(path.join(home, "GOAL.md"));
    if (text === null) throw new Error("GOAL.md is missing from this owner's folder.");
    return parseGoal(text, this.options.homeDir);
  }

  async info(): Promise<AppInfo> {
    const dirs = this.searchDirs();
    const runtimes = Object.fromEntries(
      RUNTIMES.map((name) => [
        name,
        {
          installed: findBinary(name, dirs) !== null,
          skillInstalled: skillInstalled(name, this.options.skillsHome),
        },
      ]),
    ) as AppInfo["runtimes"];
    return { runtimes, defaultRoot: this.options.root };
  }

  async list(): Promise<OwnerSnapshot[]> {
    return this.homes().map((home) =>
      readSnapshot(home, {
        runner: this.runnerSettings(home),
        example: this.isExample(home),
        running: this.runner.isRunning(home),
        homeDir: this.options.homeDir,
      }),
    );
  }

  async create(input: NewOwner & { runtime: Runtime }): Promise<string> {
    checkRuntime(input.runtime);
    const templates = path.join(this.options.skillsDir, "owner", "templates");
    const home = canonical(createHome(this.options.root, templates, input));
    const runner = { ...this.runnerSettings(home), runtime: input.runtime, dailyAt: null };
    this.settings.update((data) => {
      data.removed = data.removed.filter((h) => h !== home);
      data.runners[home] = runner;
    });
    this.changed();
    return home;
  }

  /** Lists a folder the user picked. */
  add(folder: string): string {
    const home = canonical(folder);
    if (!isHome(home)) throw new Error("That folder has no GOAL.md, so it is not an owner's home.");
    this.settings.update((data) => {
      data.removed = data.removed.filter((h) => h !== home);
      if (!data.homes.includes(home)) data.homes.push(home);
    });
    this.changed();
    return home;
  }

  async openExamples(): Promise<string[]> {
    const source = this.options.examplesDir;
    const names = isDirectory(source)
      ? // Reversed, so the most familiar one (SEO) comes first.
        fs.readdirSync(source).sort().reverse().filter((name) => isHome(path.join(source, name)))
      : [];
    if (!names.length) throw new Error("This copy of the app does not include the sample owners.");
    return names.map((name) => {
      const home = path.join(this.options.userData, "examples", name);
      if (!isHome(home)) {
        if (fs.existsSync(home)) throw new Error(`The sample at ${home} is damaged. Delete that folder and try again.`);
        copyTree(path.join(source, name), home);
      }
      return this.add(home);
    });
  }

  async remove(home: string): Promise<void> {
    this.check(home);
    if (this.runner.isRunning(home)) throw new Error("Stop the current run before removing this owner.");
    await this.exclusive(() => this.scheduler.remove(home));
    this.settings.update((data) => {
      data.homes = data.homes.filter((h) => h !== home);
      delete data.runners[home];
      if (!data.removed.includes(home)) data.removed.push(home);
    });
    this.runner.forget(home);
    this.changed();
  }

  // ---- Files

  async decide(home: string, itemId: string, decision: string): Promise<void> {
    this.check(home);
    edit.decide(home, itemId, decision);
  }

  async addFeedback(home: string, text: string): Promise<void> {
    this.check(home);
    edit.addFeedback(home, text);
  }

  async setGoalSetting(home: string, patch: edit.GoalPatch): Promise<void> {
    this.check(home);
    edit.setGoalSetting(home, patch);
  }

  async readFile(home: string, file: MemoryFile): Promise<string> {
    this.check(home);
    return edit.readMemory(home, file);
  }

  async writeFile(home: string, file: MemoryFile, text: string, before: string): Promise<void> {
    this.check(home);
    edit.writeMemory(home, file, text, before);
  }

  // ---- Running

  async installSkill(runtime: Runtime): Promise<void> {
    checkRuntime(runtime);
    installSkill(runtime, this.options.skillsDir, this.options.skillsHome);
    this.options.onChange();
  }

  async run(home: string, kind: RunKind | "auto"): Promise<void> {
    this.check(home);
    if (!KINDS.includes(kind)) throw new Error("That is not a kind of run.");
    if (this.isExample(home)) throw new Error(EXAMPLE_REFUSAL);
    if (this.runner.isRunning(home)) throw new Error("This owner is already running.");
    const goal = this.goal(home);
    if (goal.status === "paused") throw new Error("This owner is paused. Resume it before running it.");
    if (goal.status === "onboarding") {
      throw new Error("This owner is not set up yet. Setting it up is a conversation, so do that in Terminal first.");
    }
    if (lockState(home) === "held") {
      throw new Error("Another run is already working on this owner. Wait for it to finish.");
    }
    const { runtime, access, allowedTools } = this.runnerSettings(home);
    const dirs = this.searchDirs();
    const command = requireRuntime(runtime, dirs);
    requireSkill(runtime, this.options.skillsHome);
    const prompt = runPrompt(home, kind);
    const input = { prompt, home, access, allowedTools, repos: goal.repos.filter(isDirectory) };
    const args = runArgs(runtime, input, true);
    const env = { ...childEnv(this.options.env, dirs), ...runtimeEnv(runtime, input, this.options.env) };
    this.runner.start({ home, kind, runtime, command, args, env });
    this.changed();
  }

  async stop(home: string): Promise<void> {
    this.check(home);
    await this.runner.stop(home);
  }

  async lastRun(home: string): Promise<RunState | null> {
    this.check(home);
    return this.runner.last(home);
  }

  async onboardInTerminal(home: string): Promise<void> {
    this.check(home);
    if (this.isExample(home)) throw new Error(EXAMPLE_REFUSAL);
    if (this.options.platform !== "darwin") throw new Error("Opening Terminal is only available on macOS for now.");
    const goal = this.goal(home);
    const { runtime, access, allowedTools } = this.runnerSettings(home);
    const dirs = this.searchDirs();
    const binary = requireRuntime(runtime, dirs);
    requireSkill(runtime, this.options.skillsHome);
    const input = { prompt: onboardPrompt(home), home, access, allowedTools, repos: goal.repos.filter(isDirectory) };
    const script = commandScript(home, [binary, ...interactiveArgs(runtime, input)], {
      PATH: dirs.join(path.delimiter),
      ...runtimeEnv(runtime, input, this.options.env),
    });
    const file = writeCommandFile(script);
    const { code, stderr } = await this.options.exec("/usr/bin/open", ["-a", "Terminal", file]);
    if (code !== 0) {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
      throw new Error(`Terminal could not be opened. ${stderr}`.trim());
    }
  }

  // ---- Schedule

  async setRunner(home: string, patch: Partial<RunnerSettings>): Promise<void> {
    this.check(home);
    await this.exclusive(async () => {
      const next = { ...this.runnerSettings(home) };
      if (patch.runtime !== undefined) next.runtime = checkRuntime(patch.runtime);
      if (patch.access !== undefined) {
        if (patch.access !== "full" && patch.access !== "limited") throw new Error("Choose full or limited access.");
        next.access = patch.access;
      }
      if (patch.allowedTools !== undefined) next.allowedTools = checkToolRules(patch.allowedTools);
      if (patch.dailyAt !== undefined) {
        if (patch.dailyAt !== null) parseTime(patch.dailyAt);
        next.dailyAt = patch.dailyAt;
      }
      if (next.dailyAt === null) {
        await this.scheduler.remove(home);
      } else {
        if (this.isExample(home)) throw new Error("This is a sample owner, so it can't be scheduled.");
        if (!this.scheduler.supported) throw new Error("Scheduling is only available on macOS for now.");
        const goal = this.goal(home);
        if (goal.status === "onboarding") throw new Error("Finish setting up this owner before scheduling it.");
        const job = this.job(home, next, goal);
        if (!this.scheduler.isCurrent(job)) await this.scheduler.install(job);
      }
      this.refused.delete(home);
      this.settings.update((data) => {
        data.runners[home] = next;
      });
    });
    this.options.onChange();
  }

  private job(home: string, settings: RunnerSettings, goal: Goal): Job {
    const binary = requireRuntime(settings.runtime, this.searchDirs());
    requireSkill(settings.runtime, this.options.skillsHome);
    const input = {
      prompt: runPrompt(home, "auto", true),
      home,
      access: settings.access,
      allowedTools: settings.allowedTools,
      repos: goal.repos.filter(isDirectory),
    };
    return {
      home,
      command: [binary, ...runArgs(settings.runtime, input, false)],
      dailyAt: settings.dailyAt!,
      // Not this process's PATH, which depends on how the app was opened.
      env: {
        PATH: [...new Set([path.dirname(binary), ...searchPath(this.options.homeDir)])].join(path.delimiter),
        ...runtimeEnv(settings.runtime, input),
      },
      logFile: path.join(this.options.userData, "logs", `${jobLabel(home)}.log`),
    };
  }

  /** Repos live in GOAL.md, so an edit there can leave a schedule out of date. */
  private refreshSchedules(): Promise<void> {
    if (!this.scheduler.supported) return Promise.resolve();
    return this.exclusive(async () => {
      for (const [home, settings] of Object.entries(this.settings.data.runners)) {
        if (!settings.dailyAt || !isHome(home)) continue;
        try {
          const goal = this.goal(home);
          if (goal.status === "onboarding") continue;
          const job = this.job(home, settings, goal);
          const wanted = JSON.stringify(job);
          if (this.scheduler.isCurrent(job) || this.refused.get(home) === wanted) continue;
          // Try again on a later change instead of ending the run.
          if (await this.scheduler.isRunning(home)) continue;
          this.refused.set(home, wanted);
          await this.scheduler.install(job);
          this.refused.delete(home);
        } catch (err) {
          console.error(`Could not refresh the schedule for ${home}:`, err);
        }
      }
    });
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const result = this.scheduling.then(task);
    this.scheduling = result.catch(() => {});
    return result;
  }
}

function checkRuntime(runtime: Runtime): Runtime {
  if (!RUNTIMES.includes(runtime)) throw new Error("Choose Claude Code, Codex or OpenCode.");
  return runtime;
}
