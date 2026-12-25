import type { Experiment, OwnerSnapshot } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { countBy, formatDay } from "@/lib/format";
import { Empty, Field, SectionTitle } from "./common";

const STATUS = {
  running: { label: "Running", badge: "info" },
  won: { label: "Won", badge: "success" },
  lost: { label: "Lost", badge: "destructive" },
  inconclusive: { label: "Inconclusive", badge: "default" },
} as const;

export function Experiments({ owner }: { owner: OwnerSnapshot }) {
  const list = owner.experiments;
  if (!list.length) {
    return <Empty>No bets yet. Each change it ships gets a prediction here first.</Empty>;
  }
  const n = countBy(list);
  const running = list.filter((e) => e.status === "running");
  // Latest check first: that is the order in which the results came in.
  const settled = list
    .filter((e) => e.status !== "running")
    .sort((a, b) => b.checkOn.localeCompare(a.checkOn));
  return (
    <div className="grid gap-5">
      {running.length > 0 && (
        <section>
          <SectionTitle>Running</SectionTitle>
          <div className="grid gap-2">
            {running.map((e, i) => (
              <Bet key={i} bet={e} />
            ))}
          </div>
        </section>
      )}
      {settled.length > 0 && (
        <section>
          <SectionTitle
            aside={`${n.won} won, ${n.lost} lost, ${n.inconclusive} inconclusive`}
          >
            Settled
          </SectionTitle>
          <div className="grid gap-2">
            {settled.map((e, i) => (
              <Bet key={i} bet={e} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Bet({ bet }: { bet: Experiment }) {
  const s = STATUS[bet.status];
  return (
    <Card asChild className="gap-0 px-3.5 py-2.5">
      <article>
        <div className="flex items-start gap-3">
          <h3 className="min-w-0 flex-1 text-sm font-medium">{bet.name}</h3>
          <Badge variant={s.badge}>{s.label}</Badge>
        </div>
        {bet.change && (
          <p className="mt-1 max-w-[80ch] text-sm leading-relaxed text-muted-foreground">
            {bet.change}
          </p>
        )}
        <dl className="mt-2 grid grid-cols-2 gap-x-6 border-t border-border pt-2">
          <Field label={bet.shipped ? `Predicted, shipped ${formatDay(bet.shipped)}` : "Predicted"}>
            {bet.prediction || "No prediction written"}
          </Field>
          <Field label="Result">
            {bet.result || (
              <span className="text-muted-foreground">
                {bet.checkOn ? `Due ${formatDay(bet.checkOn)}` : "No check date"}
              </span>
            )}
          </Field>
        </dl>
      </article>
    </Card>
  );
}
