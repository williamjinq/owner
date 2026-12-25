// Every owner at a glance. A card opens its owner.
import { useMemo } from "react";
import { FolderOpen, Plus } from "lucide-react";
import type { OwnerSnapshot } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatNextRun, formatNumber, plural, relativeTime, waitingCount } from "@/lib/format";
import { metricSeries, predictionsBy } from "@/lib/replay";
import { SpiralGlyph } from "@/loop/spiral-glyph";
import { StatusDot, stateLabel } from "./common";
import { Sparkline } from "./sparkline";

export function Gallery({
  owners,
  onOpen,
  onNew,
  onAdd,
}: {
  owners: OwnerSnapshot[];
  onOpen: (home: string) => void;
  onNew: () => void;
  onAdd: () => void;
}) {
  const waiting = owners.reduce((n, o) => n + waitingCount(o), 0);
  const running = owners.filter((o) => o.running).length;
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header data-drag-region className="flex h-11 shrink-0 items-center gap-2.5 border-b border-border pl-4 pr-2.5">
        <h1 className="text-sm font-medium">All owners</h1>
        <span className="text-xs text-muted-foreground">
          {[plural(owners.length, "owner"), running && `${running} running`, waiting && `${waiting} waiting on you`]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={onAdd}>
            <FolderOpen className="size-3.5" />
            Add folder
          </Button>
          <Button size="sm" variant="secondary" onClick={onNew}>
            <Plus className="size-3.5" />
            New owner
          </Button>
        </div>
      </header>
      <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto p-4">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
          {owners.map((o, i) => (
            <li key={o.home} className="rule-in min-w-0" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
              <OwnerCard owner={o} onOpen={() => onOpen(o.home)} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function OwnerCard({ owner, onOpen }: { owner: OwnerSnapshot; onOpen: () => void }) {
  const [name, points] = useMemo(
    () => metricSeries(owner.metrics, owner.northStar)[0] ?? ["", []],
    [owner.metrics, owner.northStar],
  );
  const sorted = useMemo(() => [...points].sort((a, b) => a.ts - b.ts), [points]);
  const first = sorted[0];
  const last = sorted.at(-1);
  const delta = first && last ? last.value - first.value : 0;
  const waiting = waitingCount(owner);
  const bets = predictionsBy(owner.experiments, "9999-12-31");
  const report = owner.runs[0];
  const changes = owner.method.history.length;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus-ring group relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-left transition-colors hover:border-border-strong hover:bg-card-hover"
    >
      <span className="flex w-full items-center gap-2 px-3.5 pt-3">
        <StatusDot owner={owner} />
        <span className="min-w-0 truncate text-sm font-medium">{owner.name}</span>
        {owner.example && <Badge>Sample</Badge>}
        {waiting > 0 && (
          <span
            title={`${waiting} waiting on you`}
            className="ml-auto flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-hot px-1 text-[10px] font-semibold tabular-nums text-black"
          >
            {waiting}
            <span className="sr-only"> waiting on you</span>
          </span>
        )}
      </span>

      <span className="flex w-full items-center gap-3 px-3.5 pt-1.5">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-xs text-muted-foreground">{name || "No metric yet"}</span>
          <span className="mt-1.5 block text-[32px] font-medium leading-none tracking-tight tabular-nums">
            {last ? formatNumber(last.value) : "—"}
          </span>
          <span className="mt-1.5 block text-xs tabular-nums text-muted-foreground">
            {first && last && first !== last
              ? `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${formatNumber(Math.abs(delta))} from ${formatNumber(first.value)}`
              : stateLabel(owner)}
          </span>
        </span>
        <SpiralGlyph
          method={owner.method}
          className="size-[104px] shrink-0 transition-transform duration-700 ease-out-quart group-hover:rotate-[24deg] motion-reduce:transform-none"
        />
      </span>

      <Sparkline points={points} className="mt-1 h-11 w-full" />

      <span className="flex w-full flex-1 flex-col border-t border-border px-3.5 py-2.5">
        <span className="line-clamp-2 min-h-[2lh] text-xs leading-relaxed text-foreground/80">
          {report?.summary ?? owner.goal}
        </span>
        <span className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
          <span>{changes ? plural(changes, "method change") : "No method changes"}</span>
          {bets.of > 0 && (
            <span>
              {bets.right} of {bets.of} right
            </span>
          )}
          <span className="ml-auto truncate">
            {owner.running
              ? "Running"
              : owner.nextRunAt
                ? formatNextRun(owner.nextRunAt)
                : report && relativeTime(report.ts)}
          </span>
        </span>
      </span>
    </button>
  );
}
