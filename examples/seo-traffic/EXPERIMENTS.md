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

## Rewrite the titles of the 20 oldest recipes (lost)
- Hypothesis: Old titles do not say what makes the recipe worth opening.
- Change: New titles that name the main ingredient and the cooking time.
- Metric and predicted move: Search clicks a week, from 2,130 to 2,300.
- Shipped: 2026-10-07
- Check on: 2026-10-28
- Result: 2,200. Far below the prediction. Only 7 of the 20 pages are seen often in search. Left on, because the new titles are clearer.

## Link related recipes to each other (won)
- Hypothesis: Google finds good pages late when few pages link to them.
- Change: Added three links to related recipes on 30 pages.
- Metric and predicted move: Pages with 10+ clicks a week, from 57 to 61.
- Shipped: 2026-10-13
- Check on: 2026-11-03
- Result: 62. Slightly better than predicted.

## Merge nine pairs of duplicate recipes (won)
- Hypothesis: Two pages for the same dish split the clicks and both rank lower.
- Change: Kept the better page of each pair and redirected the other one to it.
- Metric and predicted move: Clicks on the nine merged recipes, 10 points ahead of untouched pages.
- Shipped: 2026-10-27
- Check on: 2026-11-17
- Result: 14 points ahead. Merged recipes gained 5% while untouched pages lost 9% after the Google update.

## Make recipe photos load faster (lost)
- Hypothesis: Slow pages rank lower.
- Change: Smaller photo files on 60 recipes. Load time went from 3.4 s to 1.9 s.
- Metric and predicted move: Clicks on the 60 recipes, 6 points ahead of untouched pages.
- Shipped: 2026-10-29
- Check on: 2026-11-26
- Result: 1 point ahead. They lost 8% and untouched pages lost 9%. Left on, because it is better for readers.

## Write six pages for searches the site cannot answer (won)
- Hypothesis: People already find the site with questions that no page answers.
- Change: Six new pages, such as how to freeze soup. A cook wrote and tested each one.
- Metric and predicted move: Clicks a week on the six new pages, from 0 to 90.
- Shipped: 2026-11-11
- Check on: 2026-12-09
- Result: 118. Better than predicted. Two of the six pages bring 81 of them.

## Add cooking time and calories to the recipe data (won)
- Hypothesis: Search results that show the cooking time get more clicks.
- Change: Added both to the structured data of 90 recipes. Both already appear on the page.
- Metric and predicted move: Clicks on the 90 recipes, 8 points ahead of untouched pages.
- Shipped: 2026-11-12
- Check on: 2026-12-03
- Result: 11 points ahead. They gained 25% and untouched pages gained 14%, helped by the holiday week.

## Rewrite the introductions of pages that fell (lost)
- Hypothesis: The Google update favors pages that get to the recipe sooner.
- Change: Shorter introductions on 15 pages that lost the most clicks.
- Metric and predicted move: Clicks on the 15 pages, 8 points ahead of untouched pages.
- Shipped: 2026-11-18
- Check on: 2026-12-10
- Result: 2 points behind. No sign that the introductions were the reason. Switched back.

## Put holiday recipes on the home page (inconclusive)
- Hypothesis: A link from the home page helps a recipe rank in time for the holidays.
- Change: Linked all 12 holiday recipes from the home page.
- Metric and predicted move: Clicks on the 12 holiday recipes, 10 points ahead of untouched pages.
- Shipped: 2026-11-20
- Check on: 2026-12-11
- Result: Clicks more than doubled, but holiday recipes rise every December and I had left none of them untouched to compare. Left on until January.

## Link to near misses from the most visited recipes (running)
- Hypothesis: Pages that rank just below the top results need only a little help.
- Change: Added links from the 10 most visited recipes to 25 pages that rank 5 to 15.
- Metric and predicted move: Clicks on the 25 pages, 10 points ahead of untouched pages.
- Shipped: 2026-12-08
- Check on: 2027-01-05
- Result:

## Put the words people search for first in titles (running)
- Hypothesis: People skip a title when the dish they typed comes last.
- Change: New titles on 24 soup and stew recipes. Another 24 soups and stews stay as they are.
- Metric and predicted move: Clicks on the 24 recipes, 8 points ahead of the 24 left alone.
- Shipped: 2026-12-22
- Check on: 2027-01-19
- Result:
