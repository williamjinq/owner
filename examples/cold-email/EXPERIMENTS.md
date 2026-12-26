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

## Open with a line about their stockroom (lost)
- Hypothesis: People read on when the first line is about them.
- Change: The first line names something from the company's own website.
- Metric and predicted move: Interested replies, from 1.3% to 2.5%. 300 people get it and 300 get the old line.
- Shipped: 2026-11-09
- Check on: 2026-11-20
- Result: 1.7%, or 5 of 300, against 4 of 300 for the old line. No real difference. Went back to the old line, which takes less time.

## Send at 8:00 instead of 14:00 (inconclusive)
- Hypothesis: People clear their inbox first thing in the morning.
- Change: Half of the emails go out at 8:00 in the reader's time zone.
- Metric and predicted move: Interested replies, from 1.3% to 2.5%. 300 people on each side, split evenly across the opening line test.
- Shipped: 2026-11-09
- Check on: 2026-11-20
- Result: 2.0%, or 6 of 300, against 3 of 300. Three replies can be luck, so I cannot call it. Kept 8:00, since it costs nothing.

## Write to warehouse managers instead of owners (won)
- Hypothesis: The person who counts the stock feels the problem.
- Change: Half of the emails go to warehouse managers. Planned for 300 people on each side, raised to 600 on 2026-11-23 before I had counted any results.
- Metric and predicted move: Interested replies, from 1.3% to 2.5%.
- Shipped: 2026-11-16
- Check on: 2026-12-04
- Result: 3.0%, or 18 of 600, against 8 of 600 for owners. All emails go to managers from 2026-12-07.

## End with one question instead of three (lost)
- Hypothesis: One clear question is easier to answer.
- Change: The email ends by asking only if a 15-minute call would be useful.
- Metric and predicted move: Interested replies, from 1.3% to 2.5%. 300 people on each side.
- Shipped: 2026-11-16
- Check on: 2026-11-27
- Result: 2.3%, or 7 of 300, against 8 of 300 with three questions. Both sides rose, so the change did nothing.

## Name the product in the subject (lost)
- Hypothesis: A plain subject that says what the email is about earns trust.
- Change: The subject is "Tallybarn: stock counts for small warehouses" instead of "Stock counts at" and the company name.
- Metric and predicted move: Interested replies, from 1.5% to 2.5%. 300 people on each side.
- Shipped: 2026-11-20
- Check on: 2026-12-04
- Result: 1.7%, or 5 of 300, against 6 of 300. No gain. Went back to the old subject.

## Send one short follow-up after four days (won)
- Hypothesis: Many people mean to answer and forget.
- Change: People who have not replied or opted out get one two-line follow-up. Never a second one.
- Metric and predicted move: Interested replies, from 1.7% to 2.5%. 600 people on each side.
- Shipped: 2026-11-23
- Check on: 2026-12-11
- Result: 3.0%, or 18 of 600, against 8 of 600 without it. Opt-outs did not rise. Everyone gets it from 2026-12-14.

## Cut the email from 140 words to 60 (won)
- Hypothesis: Managers read email on a phone between other jobs.
- Change: Kept the problem, one sentence on the product, and the question.
- Metric and predicted move: Interested replies, from 2.3% to 3.3%. 600 people on each side.
- Shipped: 2026-11-30
- Check on: 2026-12-18
- Result: 3.7%, or 22 of 600, against 10 of 600 for the long email. Everyone gets the short one from 2026-12-21.

## Write to wholesalers as well as online shops (lost)
- Hypothesis: Wholesalers hold more stock, so counting costs them more.
- Change: Half of the emails go to managers at wholesalers, the other half to managers at online shops.
- Metric and predicted move: Interested replies, from 2.0% to 3.5%. 600 people on each side.
- Shipped: 2026-12-07
- Check on: 2026-12-25
- Result: 2.5%, or 15 of 600, against 23 of 600 for online shops. Many wholesalers already have a system. Back to online shops only.

## Write to companies that are hiring warehouse staff (running)
- Hypothesis: A company that is hiring has more stock than its team can count.
- Change: Half of the emails go to companies with an open warehouse job on their own website.
- Metric and predicted move: Interested replies, from 2.7% to 3.7%. 600 people on each side. No emails from 2026-12-24 to 2027-01-03.
- Shipped: 2026-12-14
- Check on: 2027-01-12
- Result:

## Start with the problem, not the product (running)
- Hypothesis: A manager knows the problem but not the product.
- Change: The first sentence is about counts that do not match. The product comes second.
- Metric and predicted move: Interested replies, from 3.0% to 4.0%. 600 people on each side. No emails from 2026-12-24 to 2027-01-03.
- Shipped: 2026-12-21
- Check on: 2027-01-19
- Result:
