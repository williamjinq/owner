import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { RunState } from "../shared/types.ts";
import { Runner } from "../electron/core/runner.ts";
import type { RunnerOptions } from "../electron/core/runner.ts";
import { script, tempDir, until } from "./helpers.ts";

function setup(t: TestContext, body: string, options: Partial<RunnerOptions> = {}) {
  const dir = tempDir(t);
  const home = path.join(dir, "home");
  fs.mkdirSync(home);
  const command = script(path.join(dir, "agent"), body);
  const states: RunState[] = [];
  const runner = new Runner({ onState: (s) => states.push(s), graceMs: 300, ...options });
  t.after(() => runner.stopAll());
  const start = () =>
    runner.start({ home, kind: "auto", runtime: "claude", command, args: ["a b"], env: { PATH: "/usr/bin:/bin" } });
  const finished = () => until(() => !runner.isRunning(home));
  return { home, runner, states, start, finished, lock: path.join(home, ".lock") };
}

const say = (text: string) => `echo '{"type":"assistant","message":{"content":[{"type":"text","text":"${text}"}]}}'`;

test("a run streams its output and ends cleanly", async (t) => {
  const r = setup(t, `${say("hello")}\npwd\nprintf '%s\\n' "$1"\necho noise >&2\nmkdir .lock; rmdir .lock`);
  r.start();
  assert.throws(r.start, /already running/);
  await r.finished();
  const last = r.runner.last(r.home)!;
  assert.equal(last.exitCode, 0);
  assert.ok(last.endedAt);
  const texts = last.lines.map((l) => l.text);
  for (const text of ["hello", r.home, "a b"]) assert.ok(texts.includes(text), text);
  assert.ok(!texts.includes("noise"), "a healthy run hides stderr");
  assert.equal(r.states[0].endedAt, null);
  assert.ok(r.states.at(-1)!.endedAt);
});

test("a failed run says so and its leftover lock is removed", async (t) => {
  const r = setup(t, "mkdir .lock; echo bad login >&2; exit 3");
  r.start();
  await r.finished();
  const last = r.runner.last(r.home)!;
  assert.equal(last.exitCode, 3);
  assert.ok(last.lines.some((l) => l.text === "bad login"));
  assert.equal(last.lines.at(-1)!.text, "Claude Code exited with code 3.");
  assert.ok(!fs.existsSync(r.lock));
});

test("locks that are not surely ours stay", async (t) => {
  const full = setup(t, "mkdir .lock; touch .lock/note");
  full.start();
  await full.finished();
  assert.ok(fs.existsSync(full.lock));

  const earlier = setup(t, "true");
  fs.mkdirSync(earlier.lock);
  earlier.start();
  await earlier.finished();
  assert.ok(fs.existsSync(earlier.lock));

  const other = setup(t, "mkdir .lock", { otherRunActive: async () => true });
  other.start();
  await other.finished();
  assert.ok(fs.existsSync(other.lock));
});

test("stop ends the whole process group, even one that ignores SIGTERM", async (t) => {
  const r = setup(t, `trap '' TERM\nmkdir .lock\nsleep 60 &\necho $! > child\nwait\nsleep 60`);
  r.start();
  await until(() => fs.existsSync(path.join(r.home, "child")) && fs.readFileSync(path.join(r.home, "child"), "utf8") !== "");
  const child = Number(fs.readFileSync(path.join(r.home, "child"), "utf8"));
  await r.runner.stop(r.home);
  const last = r.runner.last(r.home)!;
  assert.equal(last.exitCode, null);
  assert.ok(last.endedAt);
  assert.throws(() => process.kill(child, 0));
  assert.ok(!fs.existsSync(r.lock));
  await assert.rejects(r.runner.stop(r.home), /did not start this run/);
});

test("the log is capped and a missing program is reported", async (t) => {
  const r = setup(t, "i=0; while [ $i -lt 50 ]; do echo line $i; i=$((i+1)); done", { maxLines: 10 });
  r.start();
  await r.finished();
  const { lines } = r.runner.last(r.home)!;
  assert.equal(lines.length, 10);
  assert.equal(lines[9].text, "line 49");

  r.runner.start({ home: r.home, kind: "work", runtime: "codex", command: "/no/such", args: [], env: {} });
  await r.finished();
  assert.match(r.runner.last(r.home)!.lines[0].text, /Codex could not be started/);
});
