import { useEffect, useRef, useState } from "react";
import type { OwnerSnapshot, RunState } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Empty, SectionTitle } from "./common";

const KIND: Record<string, string> = {
  work: "Work",
  review: "Review",
  followup: "Follow-up",
  inbox: "Inbox",
  onboard: "Setup",
};

export function Runs({ owner }: { owner: OwnerSnapshot }) {
  return (
    <div className="grid gap-5">
      <LiveRun home={owner.home} />
      <section>
        <SectionTitle>History</SectionTitle>
        {owner.runs.length ? (
          <Card asChild className="gap-0 py-0">
            <ol className="divide-y divide-border">
              {owner.runs.map((r, i) => (
                <li key={i} className="flex items-start gap-4 px-3.5 py-2 text-sm">
                  <span className="w-20 shrink-0 text-xs leading-5 text-muted-foreground first-letter:uppercase">
                    {relativeTime(r.ts)}
                  </span>
                  <span className="w-16 shrink-0">
                    <Badge>{KIND[r.kind] ?? r.kind}</Badge>
                  </span>
                  <p className="min-w-0 flex-1 leading-relaxed">
                    {r.summary}
                    {!r.progressed && (
                      <span className="text-muted-foreground"> No progress.</span>
                    )}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        ) : (
          <Empty>No runs yet.</Empty>
        )}
      </section>
    </div>
  );
}

function LiveRun({ home }: { home: string }) {
  const [run, setRun] = useState<RunState | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    let alive = true;
    let live = false;
    const off = api.onRun((s) => {
      if (s.home !== home) return;
      live = true;
      setRun(s);
    });
    // An event that arrives first is newer than this answer.
    void api.lastRun(home).then((s) => alive && !live && setRun(s));
    return () => {
      alive = false;
      off();
    };
  }, [home]);

  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [run]);

  if (!run) return null;
  const status =
    run.endedAt === null
      ? "Running"
      : run.exitCode === 0
        ? `Finished ${relativeTime(run.endedAt)}`
        : run.exitCode === null
          ? "Stopped"
          : `Failed with exit code ${run.exitCode}`;
  return (
    <section>
      <SectionTitle aside={status}>{run.endedAt === null ? "Current run" : "Last run here"}</SectionTitle>
      <div
        ref={log}
        tabIndex={0}
        role="log"
        aria-label="Run output"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        className="tactile-inset scrollbar-slim focus-ring max-h-80 overflow-y-auto rounded-lg bg-well px-3.5 py-2 text-sm leading-relaxed"
      >
        {run.lines.length === 0 && <p className="text-muted-foreground">Starting…</p>}
        {run.lines.map((l, i) => (
          <p
            key={i}
            className={cn(
              "whitespace-pre-wrap break-words py-0.5",
              l.kind === "tool" && "font-mono text-xs text-muted-foreground",
              l.kind === "info" && "text-muted-foreground",
              l.kind === "error" && "text-destructive",
            )}
          >
            {l.text}
          </p>
        ))}
      </div>
    </section>
  );
}
