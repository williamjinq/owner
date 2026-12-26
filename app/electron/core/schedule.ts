import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readText, writeAtomic } from "./files.ts";

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}
export type Exec = (file: string, args: string[]) => Promise<ExecResult>;

export const realExec: Exec = (file, args) =>
  new Promise((resolve) => {
    execFile(file, args, { timeout: 15_000 }, (err, stdout, stderr) => {
      const code = err ? (typeof err.code === "number" ? err.code : 1) : 0;
      resolve({ code, stdout, stderr: stderr || (err?.message ?? "") });
    });
  });

export interface Job {
  home: string;
  /** Absolute path of the binary, then its arguments. No shell is involved. */
  command: string[];
  dailyAt: string;
  /** Must include PATH: launchd starts jobs with a bare one. */
  env: Record<string, string>;
  logFile: string;
}

export function parseTime(value: string): { hour: number; minute: number } {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!m) throw new Error("Use a 24-hour time such as 09:30.");
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

export function nextRunAt(dailyAt: string, now = new Date()): number {
  const { hour, minute } = parseTime(dailyAt);
  const at = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute).getTime();
  return at(0) > now.getTime() ? at(0) : at(1);
}

export function jobLabel(home: string): string {
  return `dev.owner.app.${createHash("sha256").update(home).digest("hex").slice(0, 16)}`;
}

function xml(text: string): string {
  return (
    text
      // Control characters are not allowed in XML, even escaped.
      // oxlint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
  );
}

export function jobPlist(job: Job): string {
  const { hour, minute } = parseTime(job.dailyAt);
  const s = (text: string) => `<string>${xml(text)}</string>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  ${s(jobLabel(job.home))}
  <key>ProgramArguments</key>
  <array>
${job.command.map((arg) => `    ${s(arg)}`).join("\n")}
  </array>
  <key>WorkingDirectory</key>
  ${s(job.home)}
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key>
    <integer>${hour}</integer>
    <key>Minute</key>
    <integer>${minute}</integer>
  </dict>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(job.env)
  .map(([name, value]) => `    <key>${name}</key>\n    ${s(value)}`)
  .join("\n")}
  </dict>
  <key>StandardOutPath</key>
  ${s(job.logFile)}
  <key>StandardErrorPath</key>
  ${s(job.logFile)}
</dict>
</plist>
`;
}

export interface SchedulerOptions {
  launchAgentsDir: string;
  platform: NodeJS.Platform;
  uid: number;
  exec: Exec;
  retryMs?: number;
}

/** Daily runs through launchd, so they happen while the app is closed. */
export class Scheduler {
  private options: SchedulerOptions;

  constructor(options: SchedulerOptions) {
    this.options = options;
  }

  get supported(): boolean {
    return this.options.platform === "darwin";
  }

  private file(home: string): string {
    return path.join(this.options.launchAgentsDir, `${jobLabel(home)}.plist`);
  }

  private target(home: string): string {
    return `gui/${this.options.uid}/${jobLabel(home)}`;
  }

  /** Whether launchd is running this home's job right now. */
  async isRunning(home: string): Promise<boolean> {
    if (!this.supported || !fs.existsSync(this.file(home))) return false;
    const { code, stdout } = await this.options.exec("/bin/launchctl", ["print", this.target(home)]);
    return code === 0 && /^\s*state = running$/m.test(stdout);
  }

  isCurrent(job: Job): boolean {
    return readText(this.file(job.home)) === jobPlist(job);
  }

  async install(job: Job): Promise<void> {
    if (!this.supported) throw new Error("Scheduling is only available on macOS for now.");
    const file = this.file(job.home);
    const previous = readText(file);
    await this.unload(job.home);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.mkdirSync(path.dirname(job.logFile), { recursive: true });
    writeAtomic(file, jobPlist(job));
    const error = await this.load(file);
    if (error === null) return;

    // Put back what worked before, or leave nothing half installed.
    if (previous === null) fs.rmSync(file, { force: true });
    else {
      writeAtomic(file, previous);
      await this.load(file);
    }
    throw new Error(`macOS did not accept the schedule. ${error}`.trim());
  }

  async remove(home: string): Promise<void> {
    const file = this.file(home);
    if (!this.supported || !fs.existsSync(file)) return;
    await this.unload(home);
    fs.rmSync(file, { force: true });
  }

  private async unload(home: string): Promise<void> {
    // bootout ends the job's process, which would kill a run in the middle.
    if (await this.isRunning(home)) {
      throw new Error("A scheduled run is in progress. Wait for it to finish, then try again.");
    }
    // Fails when the job was not loaded, which is what we want anyway.
    await this.options.exec("/bin/launchctl", ["bootout", this.target(home)]);
  }

  /** Returns the error text, or null when it worked. */
  private async load(file: string): Promise<string | null> {
    let error = "";
    // bootout finishes in the background, and bootstrap fails until it has.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, this.options.retryMs ?? 400));
      const result = await this.options.exec("/bin/launchctl", ["bootstrap", `gui/${this.options.uid}`, file]);
      if (result.code === 0) return null;
      error = result.stderr.trim() || `launchctl exited with code ${result.code}.`;
    }
    return error;
  }
}
