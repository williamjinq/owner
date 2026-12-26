import fs from "node:fs";
import path from "node:path";
import { RUNTIMES } from "../../shared/types.ts";
import type { RunnerSettings } from "../../shared/types.ts";
import { readText, writeAtomic } from "./files.ts";

interface Data {
  /** Homes added by hand, outside the default folder. */
  homes: string[];
  /** Homes the user removed from the app, so the default folder won't re-add them. */
  removed: string[];
  runners: Record<string, RunnerSettings>;
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);

function readRunner(value: unknown): RunnerSettings | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<Record<keyof RunnerSettings, unknown>>;
  return {
    runtime: RUNTIMES.find((r) => r === v.runtime) ?? "claude",
    access: v.access === "limited" ? "limited" : "full",
    allowedTools: strings(v.allowedTools),
    dailyAt: typeof v.dailyAt === "string" && /^\d\d:\d\d$/.test(v.dailyAt) ? v.dailyAt : null,
  };
}

export class Settings {
  private file: string;
  data: Data = { homes: [], removed: [], runners: {} };

  constructor(userData: string) {
    this.file = path.join(userData, "settings.json");
    const text = readText(this.file);
    if (text === null) return;
    try {
      const raw = JSON.parse(text) as Record<string, unknown>;
      const runners: Data["runners"] = {};
      for (const [home, value] of Object.entries((raw.runners as object | undefined) ?? {})) {
        const runner = readRunner(value);
        if (runner) runners[home] = runner;
      }
      this.data = { homes: strings(raw.homes), removed: strings(raw.removed), runners };
    } catch {
      // Keep the unreadable file for a look, and start over.
      fs.renameSync(this.file, `${this.file}.unreadable`);
    }
  }

  update(change: (data: Data) => void): void {
    const next = structuredClone(this.data);
    change(next);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    writeAtomic(this.file, `${JSON.stringify(next, null, 2)}\n`);
    this.data = next;
  }
}
