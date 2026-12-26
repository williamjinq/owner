import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import * as parse from "../electron/core/parse.ts";
import { methodSteps, predictionsBy, readReplaced } from "../src/lib/replay.ts";

const example = path.join(import.meta.dirname, "../../examples/agent-pass-rate");
const read = (f: string) => fs.readFileSync(path.join(example, f), "utf8");

test("earlier rule sets are rebuilt from the history", () => {
  const steps = methodSteps(parse.parseMethod(read("METHOD.md")));
  assert.deepEqual(steps.map((s) => s.kind), [
    ...["start", "extended", "kept", "kept", "kept", "reverted", "kept", "reverted", "kept", "reverted", "trial"],
  ]);
  assert.deepEqual(steps.map((s) => s.rules.length), [2, 2, 3, 4, 5, 5, 6, 6, 7, 7, 7]);
  assert.equal(steps[0].rules[0], "Prefer the experiment that gives an answer soonest.");
});

test("a kept change that replaced a rule brings the old one back", () => {
  const change = { date: "2026-12-01", outcome: "kept" as const, rule: "New.", replaced: "Old", evidence: "" };
  const steps = methodSteps({ rules: ["A", "new"], trial: null, history: [change] });
  assert.deepEqual(steps.map((s) => s.rules), [["A", "Old"], ["A", "new"]]);
  assert.deepEqual(readReplaced("No written rule. I guessed."), { rule: "", habit: "I guessed." });
});

test("the prediction record matches what the example's evidence says", () => {
  const list = parse.parseExperiments(read("EXPERIMENTS.md")).experiments;
  const by = (d: string) => Object.values(predictionsBy(list, d));
  assert.deepEqual([by("2026-11-17"), by("2026-12-03"), by("2026-12-07"), by("2026-12-23")], [[1, 2], [4, 6], [4, 7], [6, 10]]);
});
