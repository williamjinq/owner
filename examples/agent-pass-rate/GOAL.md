---
name: Coding agent pass rate
status: active            # onboarding | active | paused
autonomy: auto            # draft | ask | auto
max_runs_per_day: 3
repos: []                 # absolute paths
---

# Goal

Make a small coding model solve more programming tasks by improving the harness
around it: the prompt, the tools, and the retry logic. The model stays the same.

## North-star metric

`held-out tasks solved (%)`: the share of 200 held-out tasks where all tests pass
at the end.

- Source: the scoring log. The full set is scored overnight, and each point is
  the average of the runs finished since the last point.
- Baseline: 31.0% on 2026-11-09
- Target: 65% by 2027-02-28

Supporting metric, same source:

- `cost per solved task ($)`: 0.27 on 2026-11-09. Keep it under 0.30.

## Scope

- Without asking: the prompt, the tools, the step limit, and the retry logic.
- Ask first: anything that changes the task sets or how they are scored.
- The 400 practice tasks are for trying ideas. The 200 held-out tasks are only
  for scoring.

## Constraints

- Spend at most $120 a day on model and machine time. It was $60 until 2026-12-01.
- The model does not change and is not trained.

## Never do

- Spam, fake engagement, or anything against a platform's rules.
- Read held-out transcripts, or put anything from a held-out task in the prompt.
- Let the agent see or change the tests that score it.
