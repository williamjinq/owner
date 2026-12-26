import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import type { RunKind, RunLogLine, RunState, Runtime } from "../../shared/types.ts";
import { lockId, releaseLock } from "./lock.ts";
import { readOutput } from "./output.ts";
import { RUNTIME_NAMES } from "./runtime.ts";

export interface RunRequest {
  home: string;
  kind: RunKind | "auto";
  runtime: Runtime;
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
}

export interface RunnerOptions {
  onState: (state: RunState) => void;
  /** True when some other run may own the lock, so it must be left alone. */
  otherRunActive?: (home: string) => Promise<boolean>;
  maxLines?: number;
  /** How long a stopped run gets to exit by itself. */
  graceMs?: number;
}

interface ActiveRun {
  child: ChildProcess;
  stopping: boolean;
  done: Promise<void>;
}

const MAX_PARTIAL = 16 * 1024 * 1024;
const MAX_COMPLAINTS = 20;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Splits a stream into lines, dropping any line too long to be worth keeping. */
function eachLine(stream: NodeJS.ReadableStream | null, onLine: (line: string) => void): void {
  let partial = "";
  let skipping = false;
  stream?.setEncoding("utf8");
  stream?.on("data", (chunk: string) => {
    const parts = chunk.split("\n");
    parts.forEach((part, i) => {
      if (!skipping) partial += part;
      if (partial.length > MAX_PARTIAL) skipping = true;
      if (i === parts.length - 1) return;
      if (!skipping) onLine(partial);
      partial = "";
      skipping = false;
    });
  });
  stream?.on("end", () => {
    if (partial && !skipping) onLine(partial);
  });
  stream?.on("error", () => {});
}

function groupAlive(pid: number): boolean {
  try {
    process.kill(-pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // Already gone.
  }
}

export class Runner {
  private active = new Map<string, ActiveRun>();
  private states = new Map<string, RunState>();
  private timers = new Map<string, NodeJS.Timeout>();
  private options: RunnerOptions;

  constructor(options: RunnerOptions) {
    this.options = options;
  }

  isRunning(home: string): boolean {
    return this.active.has(home);
  }

  get count(): number {
    return this.active.size;
  }

  last(home: string): RunState | null {
    return this.states.get(home) ?? null;
  }

  forget(home: string): void {
    this.states.delete(home);
  }

  start(request: RunRequest): void {
    const { home, runtime } = request;
    if (this.active.has(home)) throw new Error("This owner is already running.");
    const lockBefore = lockId(home);
    const state: RunState = { home, kind: request.kind, startedAt: Date.now(), endedAt: null, exitCode: null, lines: [] };
    this.states.set(home, state);

    // Detached makes the child lead its own process group, so stopping it also
    // stops whatever it started.
    const child = spawn(request.command, request.args, {
      cwd: home,
      env: request.env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    eachLine(child.stdout, (raw) => this.log(state, readOutput(runtime, home, raw)));
    // Codex writes its internal warnings here on healthy runs too, so this only
    // matters when a run fails.
    const complaints: RunLogLine[] = [];
    eachLine(child.stderr, (raw) => {
      if (!raw.trim()) return;
      complaints.push({ kind: "info", text: raw.trim().slice(0, 2000) });
      if (complaints.length > MAX_COMPLAINTS) complaints.shift();
    });

    const exited = new Promise<{ code: number; error: string | null }>((resolve) => {
      child.once("error", (err) => {
        resolve({ code: 127, error: `${RUNTIME_NAMES[runtime]} could not be started: ${err.message}` });
      });
      child.once("exit", (code, signal) => {
        const error =
          code === 0 ? null : `${RUNTIME_NAMES[runtime]} ${signal ? `was ended by ${signal}` : `exited with code ${code}`}.`;
        resolve({ code: code ?? 1, error });
      });
    });
    const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));

    const run: ActiveRun = { child, stopping: false, done: Promise.resolve() };
    run.done = (async () => {
      const { code, error } = await exited;
      const lockAfter = lockId(home);
      // Wait for the last output, but not for a background process holding the pipe.
      await Promise.race([closed, sleep(1000)]);
      if (run.stopping && child.pid) await this.endGroup(child.pid);
      try {
        if (!lockBefore && lockAfter && !(await this.options.otherRunActive?.(home))) {
          if (releaseLock(home, lockAfter)) {
            this.log(state, [{ kind: "info", text: "The run ended without cleaning up, so its lock was removed." }]);
          }
        }
      } catch {
        // Unsure who owns the lock: leave it.
      }
      if (run.stopping) this.log(state, [{ kind: "info", text: "Stopped." }]);
      else if (error) this.log(state, [...complaints, { kind: "error", text: error }]);
      state.exitCode = run.stopping ? null : code;
      state.endedAt = Date.now();
      this.active.delete(home);
      this.emit(home);
    })();
    this.active.set(home, run);
    this.emit(home);
  }

  async stop(home: string): Promise<void> {
    const run = this.active.get(home);
    if (!run) throw new Error("The app did not start this run, so it can't stop it.");
    if (!run.stopping) {
      run.stopping = true;
      const pid = run.child.pid;
      if (pid) {
        signalGroup(pid, "SIGTERM");
        const timer = setTimeout(() => signalGroup(pid, "SIGKILL"), this.options.graceMs ?? 5000);
        void run.done.finally(() => clearTimeout(timer));
      }
    }
    await run.done;
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.active.keys()].map((home) => this.stop(home)));
  }

  /** The agent is gone; give anything it left behind a moment, then end it. */
  private async endGroup(pid: number): Promise<void> {
    for (let i = 0; i < 10 && groupAlive(pid); i++) await sleep(50);
    if (groupAlive(pid)) signalGroup(pid, "SIGKILL");
  }

  private log(state: RunState, lines: RunLogLine[]): void {
    if (!lines.length) return;
    state.lines.push(...lines);
    const extra = state.lines.length - (this.options.maxLines ?? 500);
    if (extra > 0) state.lines.splice(0, extra);
    // Output comes in bursts, and each update carries the whole log.
    if (!this.timers.has(state.home)) {
      this.timers.set(state.home, setTimeout(() => this.emit(state.home), 100));
    }
  }

  private emit(home: string): void {
    clearTimeout(this.timers.get(home));
    this.timers.delete(home);
    const state = this.states.get(home);
    if (state) this.options.onState(structuredClone(state));
  }
}
