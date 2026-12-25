# Playbook

What I know about the goal. Rewritten at each review.

Last rewritten 2026-12-23, when 57.5% of the held-out tasks were solved at $0.24
each. The target is 65% by 2027-02-28.

## Current focus

Long tasks, and tasks the agent misreads at the start.

## What works

- Making the agent check its work with real tests. Solved tasks went from 31.5% to 36.0%.
- Removing obstacles in the tools. Accepting edits with wrong spacing took it from 40.5% to 45.0%.
- Helping the agent find and remember files. Code search and the file list gained 4.5 and 3.0 points.
- A fresh second attempt. It took solved tasks from 48.0% to 52.2%, for $0.03 more each.
- Summarizing old steps on long tasks. Solved tasks went from 52.5% to 56.3%.

## What does not work

- More instructions. A worked example and a plan step both cost more. One gained 0.5 points and the other lost 0.8.
- Asking the agent to review its own change without running anything.
- Trusting one practice run. The same harness can score 3 points apart on two runs.

## Open questions

- Which half of the lost pair did the harm, the shorter prompt or the missing tools?
- Do summaries of old steps drop something that short tasks need?
