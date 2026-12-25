import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseFrontMatter } from "../electron/core/frontmatter.ts";
import { readSnapshot } from "../electron/core/homes.ts";
import {
  parseExperiments,
  parseGoal,
  parseInbox,
  parseMethod,
  parseMetrics,
  parseRuns,
  parseSchedule,
} from "../electron/core/parse.ts";
import { EXAMPLES, tempDir, TEMPLATES } from "./helpers.ts";

const template = (name: string) => fs.readFileSync(path.join(TEMPLATES, name), "utf8");

test("front matter: scalars, comments, quotes, and lists", () => {
  const { data, body } = parseFrontMatter(
    `---\nname: "A: \\"b\\" # c"  # note\nstatus: active # x\nurl: a#b\nempty:   # nothing\nrepos:\n  # first\n  - /a b # x\n\n- '/it''s'\ninline: [ /x, "/y, z" ] # c\nstatus: paused\n---\nBody`,
  );
  assert.deepEqual(data, {
    name: 'A: "b" # c',
    status: "active",
    url: "a#b",
    empty: "",
    repos: ["/a b", "/it's"],
    inline: ["/x", "/y, z"],
  });
  assert.equal(body, "Body");
});

test("templates parse as an empty owner", () => {
  const goal = parseGoal(template("GOAL.md"));
  assert.deepEqual(
    [goal.name, goal.status, goal.autonomy, goal.maxRunsPerDay, goal.repos, goal.goal, goal.northStar, goal.problems],
    ["", "onboarding", "ask", 3, [], "", "", []],
  );
  assert.deepEqual(parseInbox(template("INBOX.md")), []);
  assert.deepEqual(parseExperiments(template("EXPERIMENTS.md")), { experiments: [], problems: [] });
  const method = parseMethod(template("METHOD.md"));
  assert.equal(method.rules.length, 2);
  assert.equal(method.trial, null);
  assert.deepEqual(method.history, []);
  assert.deepEqual(parseSchedule(template("SCHEDULE.md")), { nextReview: "", followUps: [] });
});

test("goal: sections, repos, and problems", () => {
  const goal = parseGoal(
    `\uFEFF---\r\nname: X\r\nstatus: Active\r\nautonomy: yolo\r\nmax_runs_per_day: many\r\nrepos: [~/a, b, /c]\r\n---\r\n# Goal\r\nGrow.\r\n\r\n\`\`\`\r\n# not a heading\r\n\`\`\`\r\n<!-- hidden -->\r\n## North Star metric\r\nVisits\r\n### Source\r\nLogs\r\n## Scope\r\nx`,
    "/Users/me",
  );
  assert.equal(goal.status, "active");
  assert.equal(goal.autonomy, "ask");
  assert.deepEqual(goal.repos, ["/Users/me/a", "/c"]);
  assert.equal(goal.goal, "Grow.\n\n```\n# not a heading\n```");
  assert.equal(goal.northStar, "Visits\n### Source\nLogs");
  assert.equal(goal.problems.length, 3);
});

test("goal: unreadable settings keep the text and assume nothing runs", () => {
  for (const source of ["# Goal\n\nGrow.", "---\nstatus: active\n# Goal\n\nGrow."]) {
    const goal = parseGoal(source);
    assert.equal(goal.status, "onboarding");
    assert.equal(goal.goal, "Grow.");
    assert.equal(goal.problems.length, 1);
  }
});

test("inbox: tolerant fields, comments, fences, order, and ids", () => {
  const items = parseInbox(`# Inbox
<!--
## 2026-01-01 Hidden
- Decision: x
-->
## 2026-12-01 Same
- KIND: Approval
- **Details:** First line
  continues here

  - Decision: nested, not a field
  \`\`\`md
## 2026-12-09 In code
- Decision: no
  \`\`\`
- Constructor: an unknown label stays in the text
- decision: <!-- your answer -->
- Handled:

## 2026-12-01 Same
- Kind: blocker
- Decision:
  Yes,
  do it
- Handled: 2026-12-02

## 2026-12-05: Broken fence and comment
- Details: see <!-- and
\`\`\`
- Decision:

## Notes
Just text.

## 2026-12-03 Bare
Only prose.
`);
  assert.deepEqual(
    items.map((i) => i.id),
    ["2026-12-05: Broken fence and comment#1", "2026-12-03 Bare#1", "2026-12-01 Same#1", "2026-12-01 Same#2"],
  );
  const [broken, bare, first, second] = items;
  assert.equal(broken.title, "Broken fence and comment");
  assert.equal(bare.details, "Only prose.");
  assert.equal(first.kind, "approval");
  assert.equal(first.decision, "");
  assert.match(first.details, /^First line\ncontinues here\n\n- Decision: nested/);
  assert.match(first.details, /In code[\s\S]*Constructor: an unknown label/);
  assert.equal(second.decision, "Yes,\ndo it");
  assert.equal(second.handled, "2026-12-02");
});

test("inbox: items under group headings", () => {
  const items = parseInbox("# Inbox\n## Open\n### 2026-12-01 A\n- Kind: question\n- Decision:\n## Done\n### 2026-11-01 B\n- Decision: ok\n");
  assert.deepEqual(items.map((i) => i.title), ["A", "B"]);
});

test("experiments: every heading style", () => {
  const { experiments, problems } = parseExperiments(`# Experiments
## A-b test (running)
- Hypothesis: h
  more
- Metric and predicted move: up 5%
- Check on: 2026-12-20
## B — won
- Result: up
## C — status: lost
- Change: c
## D (Inconclusive, 2026-12-01)
- Shipped: x
## E - running
## F
- Status: won
## G
- Change: unclear
## About
Words.
`);
  assert.deepEqual(
    experiments.map((e) => [e.name, e.status]),
    [
      ["A-b test", "running"],
      ["B", "won"],
      ["C", "lost"],
      ["D", "inconclusive"],
      ["E", "running"],
      ["F", "won"],
      ["G", "running"],
    ],
  );
  assert.equal(experiments[0].hypothesis, "h\nmore");
  assert.equal(experiments[0].prediction, "up 5%");
  assert.equal(problems.length, 1);
});

test("method: rules, trial, canonical and free-text history", () => {
  const method = parseMethod(`# Method
## Rules
1. One
   wrapped
2. Two
## On trial
- New rule: Nothing ships without a baseline.
- Replaces: none
- Why: guesses
- Measure, and its value now: hit rate, 40%
- Started / check on: 2026-12-14 / 2026-12-28
## History
Date, rule, kept or reverted, and the evidence.
- 2026-12-01 kept: Rule one
  - Replaced: Old one
  - Evidence: Better,
    clearly
- 2026-12-07: Smaller bets, reverted because results were noisy.
- 2026-12-14 extended: Rule three
- Something undated
`);
  assert.deepEqual(method.rules, ["One wrapped", "Two"]);
  assert.equal(method.trial?.rule, "Nothing ships without a baseline.");
  assert.equal(method.trial?.measure, "hit rate, 40%");
  assert.equal(method.trial?.dates, "2026-12-14 / 2026-12-28");
  assert.deepEqual(
    method.history.map((h) => [h.date, h.outcome]),
    [
      ["", "unknown"],
      ["2026-12-14", "extended"],
      ["2026-12-07", "reverted"],
      ["2026-12-01", "kept"],
    ],
  );
  assert.equal(method.history[2].rule, "Smaller bets, reverted because results were noisy.");
  assert.deepEqual(method.history[3], {
    date: "2026-12-01",
    outcome: "kept",
    rule: "Rule one",
    replaced: "Old one",
    evidence: "Better,\nclearly",
  });
});

test("schedule: review date and follow-ups", () => {
  assert.deepEqual(
    parseSchedule("- Review: every 7 days. Next: 2026-12-28\n## Follow-ups\n- 2026-12-30: later\n- **2026-12-27** — sooner\n  wrapped\n- [x] 2026-12-01: done\n- None.\n"),
    {
      nextReview: "2026-12-28",
      followUps: [
        { date: "2026-12-27", note: "sooner wrapped" },
        { date: "2026-12-30", note: "later" },
      ],
    },
  );
});

test("logs: one bad line does not lose the rest", () => {
  const { metrics, problems } = parseMetrics(
    `{"ts":1766000000000,"name":"a","value":2}\n{"ts":17660\n\n{"ts":1765000000,"name":"a","value":"1.5"}\n[]\n{"ts":1766000000000,"name":"a","value":null}`,
  );
  assert.deepEqual(metrics, [
    { ts: 1765000000000, name: "a", value: 1.5 },
    { ts: 1766000000000, name: "a", value: 2 },
  ]);
  assert.deepEqual(problems, ["metrics.jsonl: 3 lines could not be read (2, 5, 6)."]);
  const { runs } = parseRuns(`{"ts":1,"kind":"x"}\n{"ts":1766000000000,"kind":"work","summary":"s","progressed":true}\nnope`);
  assert.equal(runs[0].kind, "work");
  assert.equal(runs[0].next, "");
  assert.equal(runs[1].progressed, false);
});

test("the bundled example reads without problems", () => {
  const home = path.join(EXAMPLES, fs.readdirSync(EXAMPLES).filter((n) => !n.startsWith(".")).sort()[0]);
  const s = readSnapshot(home, {
    runner: { runtime: "claude", access: "full", allowedTools: [], dailyAt: null },
    example: true,
    running: false,
    homeDir: "/Users/me",
  });
  assert.deepEqual(s.problems, []);
  assert.ok(s.goal && s.northStar && s.metrics.length && s.runs.length && s.inbox.length);
  assert.ok(s.experiments.length && s.method.rules.length && s.method.history.length && s.nextReview);
  assert.ok(s.method.history.every((h) => h.date && h.outcome !== "unknown" && h.rule && h.evidence));
  assert.ok(s.inbox.every((i) => i.date && i.details));
});

test("snapshot of an empty or missing folder reports problems instead of failing", (t) => {
  const dir = tempDir(t);
  const context = {
    runner: { runtime: "claude" as const, access: "full" as const, allowedTools: [], dailyAt: "09:00" },
    example: false,
    running: false,
    homeDir: dir,
  };
  assert.ok(readSnapshot(dir, context).problems.includes("GOAL.md is missing."));
  const gone = readSnapshot(path.join(dir, "gone"), context);
  assert.deepEqual([gone.name, gone.nextRunAt, gone.problems.length], ["gone", null, 1]);
});
