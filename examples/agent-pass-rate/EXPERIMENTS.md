# Experiments

<!-- Entry format:
## <name> (running | won | lost | inconclusive)
- Hypothesis:
- Change:
- Metric and predicted move:
- Shipped:
- Check on:
- Result:
-->

## Tell the agent to run the tests before it finishes (won)
- Hypothesis: The agent often stops while the tests still fail.
- Change: The prompt now says to run the tests and read the output before finishing.
- Metric and predicted move: Held-out tasks solved, from 31.5% to 35.5%. Practice tasks gained 9 points, but on a different draw of tasks.
- Shipped: 2026-11-10
- Check on: 2026-11-12
- Result: 36.0%. Slightly better than predicted.

## Show a worked example in the prompt (lost)
- Hypothesis: One full example teaches the agent the order of steps.
- Change: Added a solved task of about 900 words to the prompt.
- Metric and predicted move: Held-out tasks solved, from 36.0% to 39.0%. Practice tasks gained 5 points, again on a different draw.
- Shipped: 2026-11-12
- Check on: 2026-11-14
- Result: 36.5%. Almost no gain, and the cost per solved task rose from $0.25 to $0.28. Switched back.

## Add a code search tool (won)
- Hypothesis: The agent opens files one by one and runs out of steps.
- Change: Added a tool that searches the whole project for a word.
- Metric and predicted move: Held-out tasks solved, from 36.0% to 40.0%. Practice tasks gained 5 points on the same 100 tasks.
- Shipped: 2026-11-16
- Check on: 2026-11-18
- Result: 40.5%. Slightly better than predicted.

## Ask the agent to review its own change (lost)
- Hypothesis: A second look catches small mistakes.
- Change: Added a step where the agent reads its change and can correct it.
- Metric and predicted move: Held-out tasks solved, from 40.5% to 43.5%. Practice tasks gained 3 points in one run.
- Shipped: 2026-11-18
- Check on: 2026-11-22
- Result: 40.0%. No gain. The practice gain was noise. Switched back.

## Accept edits with wrong spacing (won)
- Hypothesis: Many edits are right but rejected, because the spaces do not match the file.
- Change: The edit tool now ignores differences in spaces when it looks for the text to replace.
- Metric and predicted move: Held-out tasks solved, from 40.5% to 44.5%. In 4 of 10 failed transcripts an edit was rejected for spacing.
- Shipped: 2026-11-24
- Check on: 2026-11-26
- Result: 45.0%. Slightly better than predicted.

## Keep a list of files already read (won)
- Hypothesis: The agent reads the same file again and wastes steps.
- Change: Each step now shows a short list of the files read so far.
- Metric and predicted move: Held-out tasks solved, from 45.2% to 47.5%. Practice tasks gained 3 points on average over three runs.
- Shipped: 2026-12-01
- Check on: 2026-12-03
- Result: 48.2%. Slightly better than predicted.

## Write a plan before editing (lost)
- Hypothesis: A plan keeps the agent from changing the wrong file.
- Change: The agent must write a plan before its first edit.
- Metric and predicted move: Held-out tasks solved, from 48.0% to 51.5%. Gained 4 tasks out of 30 in practice.
- Shipped: 2026-12-04
- Check on: 2026-12-07
- Result: 47.2%. The agent held on to wrong plans, and the cost per solved task rose from $0.21 to $0.25. Switched back.

## Give a second attempt when the tests fail (won)
- Hypothesis: A fresh start does better than more steps on a bad path.
- Change: If the tests still fail at the end, the agent starts once more with a note on what went wrong.
- Metric and predicted move: Held-out tasks solved, from 48.0% to 51.5%. The better of two versions gained 4 points on practice tasks. Can reach 14 of 100 failures.
- Shipped: 2026-12-08
- Check on: 2026-12-11
- Result: 52.2%. Slightly better than predicted. The cost per solved task rose from $0.21 to $0.24.

## Shorten the prompt and remove two tools (lost)
- Hypothesis: Less to read leaves more room for the task.
- Change: Cut the prompt by half and removed the two least used tools, both at once.
- Metric and predicted move: Held-out tasks solved, from 52.0% to 55.5%. Practice tasks gained 4 points.
- Shipped: 2026-12-12
- Check on: 2026-12-15
- Result: 50.3%. Worse, and I cannot tell which half did it. Switched both back.

## Summarize old steps when the context fills up (won)
- Hypothesis: On long tasks the agent loses the start of its own work.
- Change: When the context is nearly full, older steps are replaced by a short summary.
- Metric and predicted move: Held-out tasks solved, from 52.5% to 56.0%. Can reach 31 of 100 failures, the largest group.
- Shipped: 2026-12-16
- Check on: 2026-12-19
- Result: 56.3%. Slightly better than predicted. It fixed 13 tasks and broke 5.

## Show related tests before the first edit (running)
- Hypothesis: The agent misreads the task when it has not seen how the code is tested.
- Change: The first step now lists the tests that touch the files named in the task.
- Metric and predicted move: Held-out tasks solved, from 56.5% to 59.5%. Practice tasks gained 4 points on average over three runs.
- Shipped: 2026-12-22
- Check on: 2026-12-26
- Result:

## Reuse the unchanged part of the prompt between steps (running)
- Hypothesis: Most of the cost is the same text sent again at every step.
- Change: The fixed part of the prompt is now cached. The model still sees the same text.
- Metric and predicted move: Cost per solved task, from $0.24 to $0.20. Practice runs cost 17% less.
- Shipped: 2026-12-24
- Check on: 2026-12-28
- Result:
