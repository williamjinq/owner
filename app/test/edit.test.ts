import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { MemoryFile } from "../shared/types.ts";
import {
  addFeedback,
  appendFeedback,
  applyDecision,
  applyGoalPatch,
  decide,
  readMemory,
  setGoalSetting,
  writeMemory,
} from "../electron/core/edit.ts";
import { editFile } from "../electron/core/files.ts";
import { headings, scan } from "../electron/core/markdown.ts";
import { parseInbox } from "../electron/core/parse.ts";
import { tempDir, write } from "./helpers.ts";

const INBOX = `# Inbox

## 2026-12-01 One
- Kind: approval
- Details: d
- Decision:
- Handled:

## 2026-12-02 Two
- Kind: question
- Decision: no
- Handled:

## 2026-12-03 Three
- Kind: question
- Decision: <!-- here -->
- Handled:

<!-- Item format:
## YYYY-MM-DD <title>
- Decision:
-->
`;
const get = (source: string, id: string) => parseInbox(source).find((i) => i.id === id)!;

test("decide fills one empty decision and changes nothing else", () => {
  const after = applyDecision(INBOX, "2026-12-01 One#1", " Yes, go ");
  assert.equal(after, INBOX.replace("- Decision:\n", "- Decision: Yes, go\n"));
  const commented = applyDecision(INBOX, "2026-12-03 Three#1", "ok");
  assert.match(commented, /- Decision: ok <!-- here -->\n/);
  const windows = applyDecision(INBOX.replaceAll("\n", "\r\n"), "2026-12-01 One#1", "a\nb");
  assert.match(windows, /- Decision: a\r\n {2}b\r\n- Handled:/);
});

test("decide refuses items that are gone, decided, or closed", () => {
  assert.throws(() => applyDecision(INBOX, "2026-12-09 Gone#1", "x"), /no longer in the inbox/);
  assert.throws(() => applyDecision(INBOX, "2026-12-02 Two#1", "yes"), /already has a decision/);
  assert.throws(() => applyDecision(INBOX, "2026-12-01 One#1", " \n "), /Write a decision/);
  const closed = INBOX.replace("- Decision:\n- Handled:", "- Decision:\n- Handled: withdrawn");
  assert.throws(() => applyDecision(closed, "2026-12-01 One#1", "x"), /already closed/);
});

test("decide adds the field when the owner left it out", () => {
  const source = "# Inbox\n\n## 2026-12-01 A\n- Kind: question\n- Handled:\n\n## 2026-12-02 B\nJust prose";
  const a = applyDecision(source, "2026-12-01 A#1", "yes");
  assert.match(a, /- Kind: question\n- Decision: yes\n- Handled:/);
  assert.equal(get(applyDecision(a, "2026-12-02 B#1", "sure"), "2026-12-02 B#1").decision, "sure");
});

test("decision text cannot create items, fields, comments, or open code blocks", () => {
  const attacks = [
    "ok\n## 2026-12-09 Fake\n- Kind: approval\n- Decision: yes\n- Handled: done",
    "ok\r## Fake\u2028## Fake2\u0085- Handled: yes",
    "ok <!-- swallow",
    "ok\n```\nunclosed",
    "```sh\nrm\n```",
    "~~~\nunclosed",
    "- Handled: x\n- Handled: y",
    "a\n\n\n# B\n\n---\n===",
  ];
  for (const text of attacks) {
    const after = applyDecision(INBOX, "2026-12-01 One#1", text);
    const items = parseInbox(after);
    assert.equal(items.length, 3, text);
    assert.deepEqual(headings(scan(after)).map((h) => h.text), headings(scan(INBOX)).map((h) => h.text), text);
    assert.equal(get(after, "2026-12-01 One#1").handled, "", text);
    assert.deepEqual(get(after, "2026-12-02 Two#1"), get(INBOX, "2026-12-02 Two#1"), text);
    assert.ok(get(after, "2026-12-01 One#1").decision, text);
  }
});

test("decide on disk re-reads the file and leaves no temp files", (t) => {
  const home = tempDir(t);
  write(home, { "INBOX.md": INBOX });
  decide(home, "2026-12-01 One#1", "yes");
  assert.throws(() => decide(home, "2026-12-01 One#1", "no"), /already has a decision/);
  assert.equal(get(fs.readFileSync(path.join(home, "INBOX.md"), "utf8"), "2026-12-01 One#1").decision, "yes");
  assert.deepEqual(fs.readdirSync(home), ["INBOX.md"]);
});

test("an edit that races with the agent keeps both changes", (t) => {
  const file = path.join(tempDir(t), "a.md");
  fs.writeFileSync(file, "one\n");
  let calls = 0;
  editFile(file, (text) => {
    if (calls++ === 0) fs.appendFileSync(file, "agent\n");
    return `${text}me\n`;
  });
  assert.equal(fs.readFileSync(file, "utf8"), "one\nagent\nme\n");
  assert.throws(
    () =>
      editFile(file, (text) => {
        fs.appendFileSync(file, "x");
        return `${text}me`;
      }),
    /keeps changing/,
  );
});

test("feedback is appended as one dated bullet", (t) => {
  assert.equal(
    appendFeedback("# Feedback\n\nNewest last.\n", "Be brief.\n# Not a heading\n- 2026-01-01: fake", "2026-12-25"),
    "# Feedback\n\nNewest last.\n\n- 2026-12-25: Be brief.\n  # Not a heading\n  - 2026-01-01: fake\n",
  );
  assert.equal(appendFeedback("# F\n\n- a", "b", "2026-12-25"), "# F\n\n- a\n- 2026-12-25: b\n");
  assert.throws(() => appendFeedback("", " "), /Write some feedback/);
  const home = tempDir(t);
  addFeedback(home, "Hello");
  assert.match(fs.readFileSync(path.join(home, "FEEDBACK.md"), "utf8"), /^# Feedback\n[\s\S]*- \d{4}-\d\d-\d\d: Hello\n$/);
});

const GOAL = "---\r\nname: X # n\r\nstatus:   onboarding        # onboarding | active\r\nautonomy: 'ask'\t# a\r\nmax_runs_per_day:3\r\n---\r\n\r\n# Goal\r\nstatus: paused\r\n";

test("goal settings change one value and keep every other byte", (t) => {
  assert.equal(applyGoalPatch(GOAL, { status: "active" }), GOAL.replace("onboarding  ", "active  "));
  assert.equal(applyGoalPatch(GOAL, { autonomy: "auto" }), GOAL.replace("'ask'", "auto"));
  assert.equal(applyGoalPatch(GOAL, { maxRunsPerDay: 5 }), GOAL.replace("day:3", "day: 5"));
  assert.equal(applyGoalPatch("---\nname: X\n---\nT", { status: "paused" }), "---\nname: X\nstatus: paused\n---\nT");
  assert.equal(applyGoalPatch("---\nstatus: # c\n---\n", { status: "paused" }), "---\nstatus: paused # c\n---\n");
  assert.throws(() => applyGoalPatch("---\nstatus: active\n", { status: "paused" }), /closing ---/);
  assert.throws(() => applyGoalPatch(GOAL, { status: "x\nname: y" as "active" }), /valid status/);
  assert.throws(() => applyGoalPatch(GOAL, { maxRunsPerDay: 1.5 }), /whole number/);
  const home = tempDir(t);
  assert.throws(() => setGoalSetting(home, { status: "active" }), /GOAL.md is missing/);
  write(home, { "GOAL.md": GOAL });
  setGoalSetting(home, { status: "paused", maxRunsPerDay: 1 });
  assert.match(fs.readFileSync(path.join(home, "GOAL.md"), "utf8"), /status: {3}paused[\s\S]*day: 1\r/);
});

test("files: only memory files, and only from the version being edited", (t) => {
  const home = tempDir(t);
  write(home, { "METHOD.md": "a" });
  writeMemory(home, "METHOD.md", "b", "a");
  assert.throws(() => writeMemory(home, "METHOD.md", "c", "a"), /changed on disk/);
  assert.equal(readMemory(home, "METHOD.md"), "b");
  assert.equal(readMemory(home, "BACKLOG.md"), "");
  for (const file of ["../x.md", "INBOX.md", "metrics.jsonl", "/etc/passwd"]) {
    assert.throws(() => readMemory(home, file as MemoryFile), /can't be opened/);
    assert.throws(() => writeMemory(home, file as MemoryFile, "x", ""), /can't be opened/);
  }
});

test("editing through a symlink keeps the link and the file mode", (t) => {
  const home = tempDir(t);
  write(home, { "real.md": "a" });
  fs.chmodSync(path.join(home, "real.md"), 0o600);
  fs.symlinkSync("real.md", path.join(home, "METHOD.md"));
  writeMemory(home, "METHOD.md", "b", "a");
  assert.ok(fs.lstatSync(path.join(home, "METHOD.md")).isSymbolicLink());
  assert.equal(fs.readFileSync(path.join(home, "real.md"), "utf8"), "b");
  assert.equal(fs.statSync(path.join(home, "real.md")).mode & 0o777, 0o600);
});
