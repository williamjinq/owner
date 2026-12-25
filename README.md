<img src="assets/app-icon.png" width="112" alt="">

# owner

**Make your agents owners. RSI anything.**

Most agents finish a task and forget it. An owner keeps a goal: grow a site,
improve an app, raise an eval score. It works in short runs over weeks, treats
every change as an experiment, and improves both the thing it owns and the way
it works.

`owner` is a skill for Claude Code, Codex, and other agents that support skills.
It is a protocol and a set of Markdown templates. The skill needs no server, no
database, and no code to run. There is also an optional
[desktop app](#desktop-app-optional) for macOS.

## How it works

Each owner has a home folder, and that folder is its whole memory. You can read
it, edit it, and put it in git.

| File | Purpose |
|---|---|
| `GOAL.md` | What it owns, the metric, and the limits. Yours to write |
| `INBOX.md` | What it needs you to approve or answer |
| `FEEDBACK.md` | Your standing guidance |
| `EXPERIMENTS.md` | Every change, with a prediction made before shipping |
| `PLAYBOOK.md` | What it has learned about the goal |
| `METHOD.md` | How it works, including rules it is testing on itself |

`BACKLOG.md`, `SCHEDULE.md`, a journal, and two logs cover the rest.

There are two loops:

1. **Improve the thing.** Each run measures, checks experiments that are due,
   picks the next bet, and records the result.
2. **Improve the method.** At each weekly review, the owner checks its own
   record and may change one of its working rules. The change is a trial with a
   measure and a check date. If it does not help, it is reverted.

The second loop is what we mean by RSI (recursive self-improvement). The owner
improves its written method, not the model's weights. It cannot loosen its own
limits, and it cannot change how its metric is measured to look better.

## Install

```sh
git clone https://github.com/williamjinq/owner.git
cp -R owner/skills/owner ~/.claude/skills/   # Claude Code
cp -R owner/skills/owner ~/.agents/skills/   # Codex, OpenCode
```

## Use

Ask your agent:

> Create an owner for the organic traffic of my site. The repo is ~/code/site.

It audits the current state, asks what it needs, and drafts a charter. Regular
work starts after you approve it.

To run it by hand:

> Run the owner at ~/owners/site-traffic.

To run it every day, schedule that same prompt. With cron and Claude Code:

```cron
30 9 * * * cd ~/owners/site-traffic && claude -p "Use the owner skill. Run the owner at $PWD." --permission-mode acceptEdits --allowedTools "Bash(git *)" >> ~/owners/site-traffic.log 2>&1
```

One daily run is enough. The owner works out whether a review or a follow-up is
due. Add the tools your goal needs to `--allowedTools`; cron may also need the
full path to `claude`.

## Desktop app (optional)

![The Method page replaying how an owner changed its own rules over six weeks, using sample data](assets/app-method.gif)

The app shows what is in an owner's home:

- the goal and its metrics
- each bet, with the prediction next to the result
- the inbox, where you can write your decisions
- the method, as a replay: each change to its own rules, whether it was kept or
  reverted, and how the metric and its predictions were doing at that point

![All owners: SEO, cold email, and a coding agent, using sample data](assets/app-gallery.png)

It reads and writes the same files, so you can stop using it at any time and
carry on with the skill alone. **Run now** starts one run. You can also turn on
a daily run, which uses macOS `launchd`. Both use your own Claude Code, Codex, or
OpenCode. The app finds the ones you have when it first opens, and helps you
create your first owner from a template or in your own words.

**Runs have full access by default.** The agent can run any command as you, with
no sandbox and no approval prompts, because nobody is there to answer them. The
limits in `GOAL.md` are instructions, not a lock. You can switch an owner to
limited access in Settings.

It is macOS only for now, and there is no signed download yet. To start it from
source, you need Node.js and pnpm:

```sh
cd owner/app && pnpm install && pnpm start
```

To look around first, open the examples. They are made-up data, and you can also
read them in [`examples/`](examples).

## Safety

`GOAL.md` sets how far an owner can go: `draft` (publish nothing), `ask` (the
default; you approve anything public), or `auto` (act within the scope). Every
level asks before spending money or doing something that cannot be undone.

These are instructions to the model, not a sandbox. For unattended runs, use
your agent's own permissions and give it only the credentials it needs.

## When to use it

It suits goals with a number you can check and feedback that takes days or
weeks. If you can score a change in minutes and roll it back for free, a tight
loop such as [autoresearch](https://github.com/karpathy/autoresearch) is a
better fit.

## Status

Early. The protocol comes from the Owners feature in
[Cetus](https://github.com/williamjinq/cetus), a desktop app that adds
scheduling, metric charts, and approvals from your phone. The method loop is new
here. Both loops have been tried on small test goals, not yet proven over months.

MIT
