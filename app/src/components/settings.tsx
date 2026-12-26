import { useEffect, useState } from "react";
import { RUNTIMES } from "@shared/types";
import type { Access, AppInfo, Autonomy, OwnerSnapshot } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { api, attempt } from "@/lib/api";
import { RUNTIME } from "@/lib/runtimes";
import { AgentLogo } from "./agents";
import { SectionTitle } from "./common";

const AUTONOMY: Record<Autonomy, { label: string; about: string }> = {
  draft: { label: "Draft", about: "Prepares everything. Publishes, merges and sends nothing." },
  ask: { label: "Ask", about: "Works freely in private. You approve anything public." },
  auto: { label: "Auto", about: "Acts within the scope and never-do list in GOAL.md." },
};

export function Settings({
  owner,
  info,
  onInfo,
}: {
  owner: OwnerSnapshot;
  info: AppInfo | null;
  onInfo: () => void;
}) {
  const { runner, home } = owner;
  const [tools, setTools] = useState(runner.allowedTools.join("\n"));
  const [time, setTime] = useState(runner.dailyAt ?? "09:30");
  const [cap, setCap] = useState(String(owner.maxRunsPerDay));
  useEffect(() => setTools(runner.allowedTools.join("\n")), [runner.allowedTools.join("\n")]);
  useEffect(() => setCap(String(owner.maxRunsPerDay)), [owner.maxRunsPerDay]);

  const runtime = info?.runtimes[runner.runtime];
  const list = tools
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const toolsChanged = list.join("\n") !== runner.allowedTools.join("\n");

  function saveCap() {
    const n = Number(cap);
    if (Number.isInteger(n) && n > 0 && n !== owner.maxRunsPerDay) {
      void attempt(() => api.setGoalSetting(home, { maxRunsPerDay: n }));
    } else setCap(String(owner.maxRunsPerDay));
  }

  return (
    <div className="grid max-w-2xl gap-5">
      <section>
        <SectionTitle aside="Saved in GOAL.md">Limits</SectionTitle>
        <Card className="gap-0 divide-y divide-border py-0">
          <Row label="Autonomy" about={AUTONOMY[owner.autonomy].about}>
            <SegmentedControl
              size="sm"
              value={owner.autonomy}
              aria-label="Autonomy"
              onValueChange={(v) =>
                v && void attempt(() => api.setGoalSetting(home, { autonomy: v as Autonomy }))
              }
            >
              {(Object.keys(AUTONOMY) as Autonomy[]).map((a) => (
                <SegmentedControlItem key={a} value={a}>
                  {AUTONOMY[a].label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </Row>
          <Row label="Runs per day" about="Scheduled runs stop at this number.">
            <Input
              value={cap}
              inputMode="numeric"
              aria-label="Runs per day"
              onChange={(e) => setCap(e.target.value)}
              onBlur={saveCap}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="w-16 text-center"
            />
          </Row>
        </Card>
      </section>

      {!owner.example && (
      <section>
        <SectionTitle aside="Saved in this app">Running</SectionTitle>
        <Card className="gap-0 divide-y divide-border py-0">
          <Row
            label="Agent"
            about={
              runtime && !runtime.installed
                ? `${RUNTIME[runner.runtime].label} was not found on this Mac.`
                : runtime && !runtime.skillInstalled
                  ? "It needs the owner skill before it can run."
                  : "Uses your own install and login."
            }
          >
            {runtime?.installed && !runtime.skillInstalled && (
              <Button
                size="sm"
                onClick={async () => {
                  if (await attempt(() => api.installSkill(runner.runtime))) onInfo();
                }}
              >
                Install skill
              </Button>
            )}
            <SegmentedControl
              size="sm"
              value={runner.runtime}
              aria-label="Agent"
              onValueChange={(v) =>
                void attempt(() => api.setRunner(home, { runtime: v }))
              }
            >
              {RUNTIMES.map((r) => (
                <SegmentedControlItem key={r} value={r}>
                  <AgentLogo runtime={r} className="size-3.5" />
                  {RUNTIME[r].label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </Row>
          <Row
            label="Access"
            about={
              runner.access === "full"
                ? "It can run any command on this Mac, with no sandbox and no approval prompts. GOAL.md is its only limit, and that is an instruction, not a lock."
                : RUNTIME[runner.runtime].limited
            }
          >
            <SegmentedControl
              size="sm"
              value={runner.access}
              aria-label="Access"
              onValueChange={(v: Access) => void attempt(() => api.setRunner(home, { access: v }))}
            >
              <SegmentedControlItem value="full">Full</SegmentedControlItem>
              <SegmentedControlItem value="limited">Limited</SegmentedControlItem>
            </SegmentedControl>
          </Row>
          <Row
            label="Run every day"
            about="macOS starts it at this time, even when Owner is closed. The Mac must be awake and logged in."
          >
            <Input
              type="time"
              value={time}
              aria-label="Time of the daily run"
              onChange={(e) => setTime(e.target.value)}
              onBlur={() => {
                if (runner.dailyAt && time && time !== runner.dailyAt) {
                  void attempt(() => api.setRunner(home, { dailyAt: time }));
                }
              }}
              className="w-28"
            />
            <Switch
              checked={runner.dailyAt !== null}
              aria-label="Run every day"
              onCheckedChange={(on) =>
                void attempt(() => api.setRunner(home, { dailyAt: on ? time || "09:30" : null }))
              }
            />
          </Row>
          {runner.runtime === "claude" && runner.access === "limited" && (
            <div className="px-3.5 py-2.5">
              <label htmlFor="tools" className="text-sm font-medium">
                Allowed tools
              </label>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                One Claude Code rule per line, for example Bash(git *). It can already edit files in
                its own folder and the repos in GOAL.md. Anything else is refused, because nobody is
                there to approve it. Owners write small scripts to measure things. To let it run
                them, add Bash(sh scripts/*), which allows any code it puts there.
              </p>
              <textarea
                id="tools"
                value={tools}
                spellCheck={false}
                onChange={(e) => setTools(e.target.value)}
                className="tactile-inset focus-ring mt-2.5 block min-h-20 w-full resize-y rounded-md bg-well px-3 py-2 font-mono text-xs leading-relaxed"
              />
              <Button
                size="sm"
                variant="outline"
                className="mt-2.5"
                disabled={!toolsChanged}
                onClick={() => attempt(() => api.setRunner(home, { allowedTools: list }))}
              >
                Save tools
              </Button>
            </div>
          )}
        </Card>
      </section>
      )}
    </div>
  );
}

function Row({
  label,
  about,
  children,
}: {
  label: string;
  about: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6 px-3.5 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{about}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{children}</div>
    </div>
  );
}
