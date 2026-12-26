import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { OwnerSnapshot } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { api, attempt } from "@/lib/api";
import { formatDay, formatNextRun, isWaiting, relativeTime } from "@/lib/format";
import { metricSeries, predictionsBy } from "@/lib/replay";
import { Ring } from "@/loop/ring";
import { Empty, Markdown, SectionTitle, stateLabel } from "./common";
import { WaitingItem } from "./inbox";
import { MetricChart } from "./metric-chart";

/** Requests shown here before pointing at the Inbox tab. */
const WAITING_LIMIT = 2;

export function Overview({
  owner,
  agent,
  onOpenInbox,
}: {
  owner: OwnerSnapshot;
  agent: string;
  onOpenInbox: () => void;
}) {
  const open = owner.inbox.filter(isWaiting);
  const report = owner.runs[0];

  const series = useMemo(
    () => metricSeries(owner.metrics, owner.northStar),
    [owner.metrics, owner.northStar],
  );
  const kept = useMemo(
    () => owner.method.history.filter((h) => h.outcome === "kept" && h.date),
    [owner.method.history],
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_236px] items-start gap-6">
      <div className="grid min-w-0 gap-5">
        {series.length ? (
          <section aria-label="Metrics" className="grid grid-cols-2 gap-2">
            {series.map(([name, points], i) => (
              <div key={name} className={i === 0 ? "col-span-2 min-w-0" : "min-w-0 only-of-type:col-span-2"}>
                <MetricChart name={name} points={points} large={i === 0} marks={i === 0 ? kept : undefined} />
              </div>
            ))}
          </section>
        ) : (
          <Empty>No readings yet. The owner records its first numbers while setting up.</Empty>
        )}

        {open.length > 0 && (
          <section>
            <SectionTitle>Waiting on you</SectionTitle>
            <div className="grid gap-2">
              {open.slice(0, WAITING_LIMIT).map((i) => (
                <WaitingItem key={i.id} home={owner.home} item={i} />
              ))}
            </div>
            {open.length > WAITING_LIMIT && (
              <Button size="sm" variant="ghost" className="mt-1.5" onClick={onOpenInbox}>
                View all {open.length}
              </Button>
            )}
          </section>
        )}

        <section>
          <SectionTitle aside={report && relativeTime(report.ts)}>Latest report</SectionTitle>
          {report ? (
            <Card className="gap-0 px-3.5 py-2.5 text-sm leading-relaxed">
              <p className="max-w-[75ch] whitespace-pre-line">{report.summary}</p>
              {report.next && (
                <p className="mt-1.5 max-w-[75ch] text-muted-foreground">
                  <span className="font-medium text-foreground">Next:</span> {report.next}
                </p>
              )}
            </Card>
          ) : (
            <Empty>No runs yet.</Empty>
          )}
        </section>

        <Guidance home={owner.home} />
      </div>

      <Properties owner={owner} agent={agent} />
    </div>
  );
}

function Properties({ owner, agent }: { owner: OwnerSnapshot; agent: string }) {
  const last = owner.runs[0];
  const bets = predictionsBy(owner.experiments, "9999-12-31");
  const rows: [string, string][] = [
    ["Status", stateLabel(owner)],
    ["Autonomy", owner.autonomy[0].toUpperCase() + owner.autonomy.slice(1)],
    ["Agent", owner.example ? "None, sample data" : agent],
    ...(owner.example ? [] : [["Access", owner.runner.access === "full" ? "Full" : "Limited"] as [string, string]]),
    ["Last run", last ? relativeTime(last.ts) : "Never"],
    ["Next run", owner.nextRunAt ? formatNextRun(owner.nextRunAt) : "Not scheduled"],
    ["Runs today", `${owner.runsToday} of ${owner.maxRunsPerDay}`],
    ["Next review", owner.nextReview ? formatDay(owner.nextReview) : "Not set"],
    ["Predictions", bets.of ? `${bets.right} of ${bets.of} right` : "None due yet"],
    ["Rules", String(owner.method.rules.length)],
  ];
  return (
    <aside className="sticky top-0 grid gap-4">
      <Ring radius={0.175} x={0.485} fast={owner.running} fps={30} className="-my-3 h-[190px] w-full" />
      {owner.goal && <p className="text-sm leading-relaxed">{owner.goal}</p>}
      <dl className="grid gap-px border-t border-border pt-2.5 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="flex h-[26px] items-center justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="truncate tabular-nums first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>
      {owner.northStar && (
        <div className="border-t border-border pt-3">
          <SectionTitle>Target</SectionTitle>
          <Markdown className="text-xs text-foreground/85 prose-ul:pl-4 prose-li:my-0.5">{owner.northStar}</Markdown>
        </div>
      )}
    </aside>
  );
}

function Guidance({ home }: { home: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await attempt(() => api.addFeedback(home, text.trim()))) {
      setText("");
      toast.success("Added to FEEDBACK.md");
    }
    setBusy(false);
  }

  return (
    <section>
      <SectionTitle aside="Every run reads this">Give guidance</SectionTitle>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.metaKey) void save();
        }}
        aria-label="Guidance"
        placeholder="Something it should keep in mind from now on"
        className="min-h-14 resize-none text-sm"
      />
      <Button size="sm" className="mt-2" disabled={!text.trim() || busy} onClick={save}>
        Add guidance
      </Button>
    </section>
  );
}
