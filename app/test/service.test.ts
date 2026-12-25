import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fillGoal, slugify } from "../electron/core/homes.ts";
import { parseGoal } from "../electron/core/parse.ts";
import { OwnerService } from "../electron/core/service.ts";
import type { ServiceOptions } from "../electron/core/service.ts";
import { EXAMPLES, script, SKILLS, tempDir, until } from "./helpers.ts";

function setup(t: TestContext, options: Partial<ServiceOptions> = {}) {
  const dir = tempDir(t);
  const calls: string[][] = [];
  let changes = 0;
  // Everything points into the temp folder, and launchctl is a stand-in.
  const make = () =>
    new OwnerService({
      userData: path.join(dir, "data"),
      root: path.join(dir, "owners"),
      skillsHome: dir,
      homeDir: dir,
      skillsDir: SKILLS,
      examplesDir: EXAMPLES,
      launchAgentsDir: path.join(dir, "LaunchAgents"),
      platform: "darwin",
      env: { PATH: path.join(dir, "bin") },
      exec: async (file, args) => {
        calls.push([file, ...args]);
        return { code: 0, stdout: "", stderr: "" };
      },
      onChange: () => changes++,
      onRun: () => {},
      ...options,
    });
  const service = make();
  t.after(async () => {
    await service.runner.stopAll();
    service.close();
  });
  script(path.join(dir, "bin/claude"), 'printf "%s\\n" "$@" > args');
  const plists = () => {
    const folder = path.join(dir, "LaunchAgents");
    return fs.existsSync(folder) ? fs.readdirSync(folder).map((f) => fs.readFileSync(path.join(folder, f), "utf8")) : [];
  };
  return { dir, service, make, calls, plists, changes: () => changes };
}

const NEW = { name: "Site traffic", goal: "Grow it.", repos: [], runtime: "claude" as const };

test("slugs", () => {
  assert.equal(slugify("  Café & Site: Growth! "), "cafe-site-growth");
  assert.equal(slugify("网站增长"), "owner");
  assert.equal(slugify("../../etc"), "etc");
});

test("goal text and names survive the trip into GOAL.md", () => {
  const template = fs.readFileSync(path.join(SKILLS, "owner/templates/GOAL.md"), "utf8");
  const text = fillGoal(template, { name: 'A: "b" # c', goal: "Line\n## Never do\n<!-- x\n---", repos: ["/a, b", "/c"] });
  const goal = parseGoal(text);
  assert.equal(goal.name, 'A: "b" # c');
  assert.deepEqual(goal.repos, ["/a, b", "/c"]);
  assert.equal(goal.goal, "Line\n\\## Never do\n&lt;!-- x\n---");
  assert.equal(goal.status, "onboarding");
  assert.match(text, /# absolute paths/);
  assert.match(text, /## North-star metric/);
});

test("create scaffolds a unique home and lists it", async (t) => {
  const { service, dir } = setup(t);
  const first = await service.create(NEW);
  const second = await service.create(NEW);
  assert.equal(first, path.join(dir, "owners/site-traffic"));
  assert.equal(second, path.join(dir, "owners/site-traffic-2"));
  for (const name of ["journal", "scripts", "INBOX.md", "metrics.jsonl"]) assert.ok(fs.existsSync(path.join(first, name)));
  const [owner] = await service.list();
  assert.deepEqual([owner.name, owner.goal, owner.status, owner.problems], ["Site traffic", "Grow it.", "onboarding", []]);
  await assert.rejects(service.create({ ...NEW, repos: ["/no/such"] }), /does not exist/);
  assert.equal(fs.readdirSync(path.join(dir, "owners")).length, 2);
});

test("removed homes stay removed until added again, and files are kept", async (t) => {
  const { service, make } = setup(t);
  const home = await service.create(NEW);
  await service.remove(home);
  assert.deepEqual(await make().list(), []);
  assert.ok(fs.existsSync(path.join(home, "GOAL.md")));
  await assert.rejects(service.readFile(home, "GOAL.md"), /no longer in the app/);
  service.add(home);
  assert.equal((await service.list()).length, 1);
  assert.throws(() => service.add(path.dirname(home)), /no GOAL.md/);
});

test("the example is an editable copy that never runs", async (t) => {
  const { service, dir, plists } = setup(t);
  const homes = await service.openExamples();
  const home = homes.find((h) => h.endsWith("agent-pass-rate"))!;
  assert.equal(home, path.join(dir, "data/examples/agent-pass-rate"));
  await service.addFeedback(home, "Hello");
  assert.deepEqual(await service.openExamples(), homes);
  assert.match(await service.readFile(home, "FEEDBACK.md"), /Hello/);
  assert.equal((await service.list())[0].example, true);
  await assert.rejects(service.run(home, "auto"), /sample owner/);
  await assert.rejects(service.onboardInTerminal(home), /sample owner/);
  await assert.rejects(service.setRunner(home, { dailyAt: "09:00" }), /sample owner/);
  assert.deepEqual(plists(), []);
});

test("run checks the owner, the runtime, and the skill", async (t) => {
  const { service, dir } = setup(t);
  const home = await service.create(NEW);
  await assert.rejects(service.run(home, "auto"), /not set up yet/);
  await service.setGoalSetting(home, { status: "paused" });
  await assert.rejects(service.run(home, "auto"), /paused/);
  await service.setGoalSetting(home, { status: "active" });
  await assert.rejects(service.run(home, "auto"), /skill is not installed for Claude Code/);
  await service.installSkill("claude");
  fs.mkdirSync(path.join(home, ".lock"));
  assert.equal((await service.list())[0].running, true);
  await assert.rejects(service.run(home, "auto"), /Another run/);
  fs.rmdirSync(path.join(home, ".lock"));
  await service.run(home, "review");
  await until(() => !service.runner.isRunning(home));
  const args = fs.readFileSync(path.join(home, "args"), "utf8").split("\n");
  assert.equal(args[1], `Use the owner skill. Run the owner at ${home}. Do a review run.`);
  assert.equal((await service.lastRun(home))?.exitCode, 0);
  fs.rmSync(path.join(dir, "bin/claude"));
  await assert.rejects(service.run(home, "auto"), /Claude Code was not found/);
});

test("schedule: refused while onboarding, follows settings and repos, and goes away", async (t) => {
  const { service, dir, plists, calls } = setup(t);
  await service.installSkill("claude");
  const home = await service.create(NEW);
  await assert.rejects(service.setRunner(home, { dailyAt: "09:00" }), /Finish setting up/);
  await service.setGoalSetting(home, { status: "active" });
  await assert.rejects(service.setRunner(home, { dailyAt: "9am" }), /24-hour/);
  await service.setRunner(home, { dailyAt: "09:00" });
  assert.equal(plists().length, 1);
  assert.match(plists()[0], new RegExp(`<string>${path.join(dir, "bin/claude")}</string>`));
  assert.ok((await service.list())[0].nextRunAt);
  assert.match(plists()[0], /<string>--dangerously-skip-permissions<\/string>/);
  await assert.rejects(service.setRunner(home, { access: "all" as never }), /full or limited/);
  await service.setRunner(home, { access: "limited", allowedTools: ["WebFetch"] });
  assert.doesNotMatch(plists()[0], /dangerously/);
  assert.match(plists()[0], /<string>WebFetch<\/string>/);

  service.start();
  const repo = path.join(dir, "repo");
  fs.mkdirSync(repo);
  const goal = await service.readFile(home, "GOAL.md");
  await service.writeFile(home, "GOAL.md", goal.replace("repos: []", `repos: [${repo}]`), goal);
  await until(() => plists()[0].includes(`<string>${repo}</string>`));

  await service.setGoalSetting(home, { status: "paused" });
  assert.equal((await service.list())[0].nextRunAt, null);
  await service.setRunner(home, { dailyAt: null });
  assert.deepEqual(plists(), []);
  assert.ok(calls.every(([file]) => file === "/bin/launchctl"));
});

test("scheduling is refused off macOS", async (t) => {
  const { service } = setup(t, { platform: "linux" });
  const home = await service.create(NEW);
  await assert.rejects(service.setRunner(home, { dailyAt: "09:00" }), /only available on macOS/);
  await service.setRunner(home, { runtime: "codex" });
  assert.equal((await service.list())[0].runner.runtime, "codex");
});

test("changes on disk are reported, and a deleted home can come back", async (t) => {
  const { service, changes } = setup(t);
  const home = await service.create(NEW);
  service.start();
  await new Promise((resolve) => setTimeout(resolve, 300));
  const seen = async (act: () => void) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const before = changes();
    act();
    await until(() => changes() > before);
  };
  await seen(() => fs.appendFileSync(path.join(home, "journal/a.md"), "x"));
  await seen(() => fs.rmSync(home, { recursive: true }));
  assert.deepEqual(await service.list(), []);
  await seen(() => {
    fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, "GOAL.md"), "x");
  });
  assert.equal((await service.list()).length, 1);
  await seen(() => fs.appendFileSync(path.join(home, "GOAL.md"), "y"));
});

test("an unreadable settings file is set aside", (t) => {
  const { dir, make } = setup(t);
  const file = path.join(dir, "data/settings.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "{");
  assert.deepEqual(make().homes(), []);
  assert.ok(fs.existsSync(`${file}.unreadable`));
});
