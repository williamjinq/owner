---
name: owner
description: Turn an agent into the long-running owner of a goal (grow a site, improve an app, raise an eval score) that works across many runs, keeps its memory in plain files, runs experiments, and improves its own method. Use when the user wants to create an owner, hand off an ongoing goal rather than a single task, run or review an existing owner, or resolve its inbox. Not for one-off tasks.
---

# Owner

An owner is an agent responsible for a goal over weeks, not for one task. Its
memory is a folder of plain files, called its **home**. A run starts with no
memory of earlier runs except what is in that folder.

Read `references/protocol.md` before doing anything else, then pick the case:

## Create an owner

1. Agree on a name and a goal with the user. The default home is
   `~/owners/<slug>`; use another folder if they ask.
2. Copy every file from `templates/` into the home without overwriting any file
   that already exists. Create `journal/` and `scripts/`.
3. Fill in the name and goal in `GOAL.md`, then follow *Onboarding* in the
   protocol.

## Run an owner

The user, or a scheduler, names a home and sometimes a run kind. If no kind is
given, choose it with *Which run is this* in the protocol. Do exactly one run,
then stop.

## Resolve the inbox

Show the user the open items in `INBOX.md`. Record their decision in their own
words. Only the user can make a decision; never fill one in yourself.
