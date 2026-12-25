import { useState } from "react";
import { Check, X } from "lucide-react";
import type { InboxItem, OwnerSnapshot } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { api, attempt } from "@/lib/api";
import { formatDay, isWaiting } from "@/lib/format";
import { Empty, Markdown, SectionTitle } from "./common";

const KIND = { approval: "Approval", question: "Question", blocker: "Blocker" } as const;

export function WaitingItem({ home, item }: { home: string; item: InboxItem }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const approval = item.kind === "approval";
  const text = note.trim();

  async function decide(decision: string) {
    setBusy(true);
    // On success the file watcher refreshes the list and this card goes away.
    if (!(await attempt(() => api.decide(home, item.id, decision)))) setBusy(false);
  }

  return (
    <Card className="gap-0 px-3.5 py-2.5">
      <div className="flex items-start gap-2">
        <Badge variant={item.kind === "blocker" ? "destructive" : "warning"} className="mt-px">
          {KIND[item.kind]}
        </Badge>
        <h3 className="min-w-0 flex-1 text-sm font-medium text-foreground">{item.title}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">{formatDay(item.date)}</span>
      </div>
      {item.details && (
        <Markdown className="mt-2 max-w-[75ch] text-foreground/85">{item.details}</Markdown>
      )}
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label={approval ? "Note" : "Answer"}
        placeholder={approval ? "Add a note (optional)" : "Your answer"}
        className="mt-3 min-h-9 resize-none text-sm"
        rows={1}
      />
      <div className="mt-2.5 flex gap-2">
        {approval ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => decide(text ? `Approved. ${text}` : "Approved.")}
            >
              <Check className="size-3.5" />
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => decide(text ? `Rejected. ${text}` : "Rejected.")}
            >
              <X className="size-3.5" />
              Reject
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={busy || !text} onClick={() => decide(text)}>
            Send answer
          </Button>
        )}
      </div>
    </Card>
  );
}

export function Inbox({ owner }: { owner: OwnerSnapshot }) {
  const open = owner.inbox.filter(isWaiting);
  const done = owner.inbox.filter((i) => !isWaiting(i));
  return (
    <div className="grid gap-5">
      {open.length ? (
        <div className="grid gap-2">
          {open.map((i) => (
            <WaitingItem key={i.id} home={owner.home} item={i} />
          ))}
        </div>
      ) : (
        <Empty>Nothing needs you right now.</Empty>
      )}
      {done.length > 0 && (
        <section>
          <SectionTitle>Decided</SectionTitle>
          <Card asChild className="gap-0 py-0">
            <ul className="divide-y divide-border">
              {done.map((i) => (
                <li key={i.id} className="flex gap-4 px-3.5 py-2 text-sm">
                  <span className="w-12 shrink-0 text-xs leading-5 text-muted-foreground">
                    {formatDay(i.date)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{i.title}</p>
                    <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{i.decision}</p>
                  </div>
                  <span
                    className="max-w-52 shrink-0 truncate text-xs leading-5 text-muted-foreground"
                    title={i.handled}
                  >
                    {i.handled ? "Handled" : "For the next run"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
