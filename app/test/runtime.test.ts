import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { readOutput } from "../electron/core/output.ts";
import {
  findBinary,
  installSkill,
  interactiveArgs,
  requireRuntime,
  runArgs,
  runtimeEnv,
  runPrompt,
  searchPath,
  skillInstalled,
} from "../electron/core/runtime.ts";
import { jobPlist, nextRunAt, parseTime, Scheduler } from "../electron/core/schedule.ts";
import type { ExecResult } from "../electron/core/schedule.ts";
import { commandScript, writeCommandFile } from "../electron/core/terminal.ts";
import { script, SKILLS, tempDir } from "./helpers.ts";

const input = { prompt: "P", home: "/h", access: "limited" as const, allowedTools: ["Bash(git *)", "WebFetch"], repos: ["/a", "/b c"] };

test("claude arguments: the prompt never follows a variadic flag", () => {
  assert.deepEqual(runArgs("claude", input, true), [
    ...["-p", "P", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits"],
    ...["--allowedTools", "Bash(git *)", "WebFetch", "--add-dir", "/a", "/b c"],
  ]);
  assert.deepEqual(runArgs("claude", { ...input, allowedTools: [], repos: [] }, false), [
    ...["-p", "P", "--permission-mode", "acceptEdits"],
  ]);
  assert.equal(interactiveArgs("claude", input)[0], "P");
});

test("codex arguments", () => {
  assert.deepEqual(runArgs("codex", input, true), [
    ...["exec", "--json", "--skip-git-repo-check", "--sandbox", "workspace-write", "--cd", "/h"],
    ...["--add-dir", "/a", "--add-dir", "/b c", "P"],
  ]);
  assert.equal(interactiveArgs("codex", input).at(-1), "P");
});

test("opencode arguments", () => {
  assert.deepEqual(runArgs("opencode", input, true), ["run", "--format", "json", "--dir", "/h", "P"]);
  assert.deepEqual(runArgs("opencode", input, false), ["run", "--dir", "/h", "P"]);
  assert.deepEqual(interactiveArgs("opencode", input), ["/h", "--prompt", "P"]);
});

test("opencode is allowed into the owner's repos and nothing else", () => {
  assert.deepEqual(JSON.parse(runtimeEnv("opencode", { access: "limited", repos: ["/a", "/b c"] }).OPENCODE_PERMISSION), {
    external_directory: { "/a/*": "allow", "/b c/*": "allow" },
  });
  assert.deepEqual(runtimeEnv("opencode", { access: "limited", repos: [] }), {});
  assert.deepEqual(runtimeEnv("opencode", { access: "limited", repos: ["/a"] }, { OPENCODE_PERMISSION: "{}" }), {});
  assert.deepEqual(runtimeEnv("opencode", { access: "full", repos: ["/a"] }), {});
  assert.deepEqual(runtimeEnv("claude", { access: "limited", repos: ["/a"] }), {});
});

test("full access skips prompts and sandboxes for every agent", () => {
  const full = { ...input, access: "full" as const };
  assert.deepEqual(runArgs("claude", full, false), ["-p", "P", "--dangerously-skip-permissions", "--add-dir", "/a", "/b c"]);
  assert.deepEqual(runArgs("codex", full, false), [
    ...["exec", "--skip-git-repo-check", "--dangerously-bypass-approvals-and-sandbox", "--cd", "/h", "P"],
  ]);
  assert.deepEqual(runArgs("opencode", full, false), ["run", "--dir", "/h", "--auto", "P"]);
  assert.deepEqual(interactiveArgs("claude", full).slice(0, 2), ["P", "--dangerously-skip-permissions"]);
  assert.equal(interactiveArgs("codex", full)[0], "--dangerously-bypass-approvals-and-sandbox");
  assert.deepEqual(interactiveArgs("opencode", full), ["/h", "--auto", "--prompt", "P"]);
});

test("opencode output", () => {
  const read = (value: unknown) => readOutput("opencode", "/h", JSON.stringify(value));
  const tool = (tool: string, state: object) => read({ type: "tool_use", part: { tool, state } });
  assert.deepEqual(tool("edit", { status: "completed", input: { filePath: "/h/GOAL.md" } }), [{ kind: "tool", text: "Edit GOAL.md" }]);
  assert.deepEqual(tool("skill", { status: "completed", input: { name: "owner" } }), [{ kind: "tool", text: "Use the owner skill" }]);
  assert.deepEqual(tool("bash", { status: "error", input: { command: "ls" }, error: "Denied" }), [
    { kind: "tool", text: "ls" },
    { kind: "error", text: "Denied" },
  ]);
  assert.deepEqual(read({ type: "text", part: { text: "Done" } }), [{ kind: "text", text: "Done" }]);
  assert.deepEqual(read({ type: "step_finish", part: { reason: "stop" } }), []);
  assert.deepEqual(read({ type: "error", error: { name: "ProviderAuthError", data: { message: "No key" } } }), [{ kind: "error", text: "No key" }]);
});

test("tool rules cannot smuggle in a flag", () => {
  for (const rule of ["--dangerously-skip-permissions", " -x", "", "Bash\n--x"]) {
    assert.throws(() => runArgs("claude", { ...input, allowedTools: [rule] }, true), /not a tool rule/);
  }
});

test("prompts name the home and the kind", () => {
  assert.equal(runPrompt("/h", "auto"), "Use the owner skill. Run the owner at /h.");
  assert.match(runPrompt("/h", "review"), /Do a review run\.$/);
  assert.match(runPrompt("/h", "auto", true), /scheduled run/);
});

test("binaries are found in the usual places with a minimal PATH", (t) => {
  const home = tempDir(t);
  const claude = script(path.join(home, ".local/bin/claude"), "true");
  fs.mkdirSync(path.join(home, ".bun/bin/codex"), { recursive: true });
  const dirs = searchPath(home, "/usr/bin:.:relative");
  assert.ok(!dirs.includes(".") && !dirs.includes("relative"));
  assert.equal(findBinary("claude", dirs), claude);
  assert.throws(() => requireRuntime("codex", [path.join(home, ".bun/bin")]), /Codex was not found.*Install it/);
});

test("agents installed with nvm are found, newest Node first", (t) => {
  const home = tempDir(t);
  for (const v of ["v9.1.0", "v22.3.0"]) script(path.join(home, `.nvm/versions/node/${v}/bin/codex`), "true");
  // Only this home's folders: the machine may have its own copy.
  const dirs = searchPath(home).filter((d) => d.startsWith(home));
  assert.equal(findBinary("codex", dirs), path.join(home, ".nvm/versions/node/v22.3.0/bin/codex"));
});

test("installing the skill never replaces a different copy", (t) => {
  const home = tempDir(t);
  installSkill("claude", SKILLS, home);
  installSkill("claude", SKILLS, home);
  assert.ok(skillInstalled("claude", home) && !skillInstalled("codex", home));
  const file = path.join(home, ".claude/skills/owner/SKILL.md");
  fs.writeFileSync(file, "mine");
  assert.throws(() => installSkill("claude", SKILLS, home), /different version/);
  assert.equal(fs.readFileSync(file, "utf8"), "mine");
  assert.deepEqual(fs.readdirSync(path.join(home, ".claude/skills")), ["owner"]);
});

test("output becomes readable log lines", () => {
  const claude = (value: unknown) => readOutput("claude", "/h", JSON.stringify(value));
  assert.deepEqual(
    claude({
      type: "assistant",
      message: {
        content: [
          { type: "text", text: "Hi" },
          { type: "tool_use", name: "Read", input: { file_path: "/h/GOAL.md" } },
          { type: "tool_use", name: "Bash", input: { command: "ls  -l\nx" } },
        ],
      },
    }),
    [
      { kind: "text", text: "Hi" },
      { kind: "tool", text: "Read GOAL.md" },
      { kind: "tool", text: "ls -l x" },
    ],
  );
  assert.deepEqual(claude({ type: "user", message: { content: [{ type: "tool_result", is_error: true, content: "No" }] } }), [
    { kind: "error", text: "No" },
  ]);
  assert.deepEqual(claude({ type: "result", subtype: "success", is_error: false, result: "Hi" }), []);
  assert.deepEqual(claude({ type: "result", subtype: "error_max_turns", is_error: true }), [
    { kind: "error", text: "The run failed (error max turns)." },
  ]);

  const codex = (value: unknown) => readOutput("codex", "/h", JSON.stringify(value));
  assert.deepEqual(codex({ type: "item.started", item: { type: "command_execution", command: "/bin/zsh -lc 'git status'" } }), [
    { kind: "tool", text: "git status" },
  ]);
  assert.deepEqual(codex({ type: "item.completed", item: { type: "agent_message", text: "Done" } }), [{ kind: "text", text: "Done" }]);
  assert.deepEqual(codex({ type: "turn.failed", error: { message: "Limit" } }), [{ kind: "error", text: "Limit" }]);
  assert.deepEqual(readOutput("codex", "/h", "\u001b[31mplain\u001b[0m"), [{ kind: "info", text: "plain" }]);
});

const job = {
  home: `/Users/me/owners/a & "b" <c>`,
  command: ["/bin/claude", "-p", "Run <it> & 'go'", "Bash(git *)"],
  dailyAt: "09:05",
  env: { PATH: "/usr/bin:/bin", OPENCODE_PERMISSION: '{"a":"<b>"}' },
  logFile: "/tmp/a&b.log",
};

test("plist is valid and escaped", { skip: process.platform !== "darwin" }, (t) => {
  const file = path.join(tempDir(t), "a.plist");
  fs.writeFileSync(file, jobPlist(job));
  execFileSync("plutil", ["-lint", file]);
  const read = JSON.parse(execFileSync("plutil", ["-convert", "json", "-o", "-", file], { encoding: "utf8" }));
  assert.deepEqual(read.ProgramArguments, job.command);
  assert.equal(read.WorkingDirectory, job.home);
  assert.deepEqual(read.StartCalendarInterval, { Hour: 9, Minute: 5 });
  assert.deepEqual(read.EnvironmentVariables, job.env);
  assert.match(read.Label, /^dev\.owner\.app\.[0-9a-f]{16}$/);
});

test("next run is today or tomorrow at the local time", () => {
  assert.equal(nextRunAt("09:30", new Date(2026, 11, 31, 9, 29)), new Date(2026, 11, 31, 9, 30).getTime());
  assert.equal(nextRunAt("09:30", new Date(2026, 11, 31, 9, 30)), new Date(2027, 0, 1, 9, 30).getTime());
  for (const bad of ["9:30", "24:00", "09:60", ""]) assert.throws(() => parseTime(bad), /24-hour/);
});

test("scheduler: retries, restores on failure, and never ends a run", async (t) => {
  const dir = path.join(tempDir(t), "LaunchAgents");
  const calls: string[] = [];
  let reply = (_args: string[]): Partial<ExecResult> => ({});
  const scheduler = new Scheduler({
    launchAgentsDir: dir,
    platform: "darwin",
    uid: 501,
    retryMs: 1,
    exec: async (_file, args) => {
      calls.push(args[0]);
      return { code: 0, stdout: "", stderr: "", ...reply(args) };
    },
  });
  const mine = { ...job, logFile: path.join(dir, "../logs/a.log") };
  let failures = 2;
  reply = (args) => (args[0] === "bootstrap" && failures-- > 0 ? { code: 5, stderr: "busy" } : {});
  await scheduler.install(mine);
  assert.deepEqual(calls, ["bootout", "bootstrap", "bootstrap", "bootstrap"]);
  assert.ok(scheduler.isCurrent(mine));

  reply = (args) => (args[0] === "bootstrap" ? { code: 5, stderr: "nope" } : {});
  await assert.rejects(scheduler.install({ ...mine, dailyAt: "10:00" }), /did not accept the schedule\. nope/);
  assert.ok(scheduler.isCurrent(mine));

  calls.length = 0;
  reply = (args) => (args[0] === "print" ? { stdout: "x = {\n\tstate = running\n}" } : {});
  await assert.rejects(scheduler.remove(mine.home), /in progress/);
  assert.ok(!calls.includes("bootout"));

  reply = () => ({});
  await scheduler.remove(mine.home);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("the Terminal script passes awkward text through untouched", (t) => {
  const home = path.join(tempDir(t), `it's $HOME "q" \`x\``);
  fs.mkdirSync(home);
  const echo = script(path.join(home, "echo it"), 'pwd; printf "%s|" "$PATH" "$@"');
  const file = writeCommandFile(commandScript(home, [echo, "a'b", "$(touch no)\nc"], { PATH: "/usr/bin:/bin" }), home);
  assert.equal(execFileSync(file, { encoding: "utf8" }), `${home}\n/usr/bin:/bin|a'b|$(touch no)\nc|`);
  assert.ok(!fs.existsSync(path.dirname(file)));
});
