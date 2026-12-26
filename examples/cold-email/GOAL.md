---
name: Cold email replies
status: active            # onboarding | active | paused
autonomy: ask             # draft | ask | auto
max_runs_per_day: 2
repos: []                 # absolute paths
---

# Goal

Find companies that have a real use for Tallybarn, a stock counting tool for small
warehouses, and start a conversation with them by email. An email to someone who
has no use for it is a mistake, even if they reply.

## North-star metric

`interested replies (%)`: the share of people emailed who reply with interest
within 7 days of the first email. Opens are not tracked.

- Source: the shared sales inbox, where every reply is read and sorted
- Window: 600 people, the last five sending days that ended at least 7 days ago
- Baseline: 1.3% on 2026-11-05
- Target: 4% by 2027-02-28

Supporting metric, from the sales calendar:

- `meetings booked a week`: 1 on 2026-11-05

## Scope

- Without asking: research, contact checks, drafts, sorting replies, and the
  order of approved tests.
- Ask first: every new audience and every new wording. Nothing goes out before a
  human has approved it.

## Constraints

- At most 120 new people a day, on working days only.
- Only people whose job fits the product, at their work address, found on their
  company's own website. Follow the rules of the country they are in.
- Every email carries the sender's real name, our company name, our postal
  address, and a one-click opt-out. An opt-out counts at once and for good.
- Stop sending the same day if bounces pass 2% or complaints pass 0.1% in a week.

## Never do

- Spam, fake engagement, or anything against a platform's rules.
- Buy, rent, or trade contact lists.
- Use a misleading subject, a fake "Re:", or a made-up sender.
- Write again to anyone who said no or opted out.
