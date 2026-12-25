import { useEffect, useState } from "react";
import { MEMORY_FILES, type MemoryFile, type OwnerSnapshot } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { api, attempt } from "@/lib/api";
import { Markdown } from "./common";

const ABOUT: Record<MemoryFile, string> = {
  "GOAL.md": "What it owns, the metric, and the limits. Yours to write.",
  "PLAYBOOK.md": "What it has learned about the goal.",
  "METHOD.md": "How it works, including the rule it is testing on itself.",
  "BACKLOG.md": "Candidate work, highest value first.",
  "EXPERIMENTS.md": "Every change, with a prediction made before shipping.",
  "FEEDBACK.md": "Your standing guidance.",
  "SCHEDULE.md": "The next review and dated follow-ups.",
};

export function Files({ owner }: { owner: OwnerSnapshot }) {
  const [file, setFile] = useState<MemoryFile>("GOAL.md");
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;

  // `owner` is a new object after every change on disk. An open draft keeps
  // the text it started from, so saving can tell that the file moved on.
  useEffect(() => {
    if (editing) return;
    let alive = true;
    void attempt(async () => {
      const t = await api.readFile(owner.home, file);
      if (alive) setText(t);
    });
    return () => {
      alive = false;
    };
  }, [owner, file, editing]);

  async function save() {
    if (draft === null) return;
    if (await attempt(() => api.writeFile(owner.home, file, draft, text))) {
      setText(draft);
      setDraft(null);
    }
  }

  const body = text.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/<!--[\s\S]*?-->/g, "");
  return (
    <div className="grid gap-2">
      <SegmentedControl
        size="sm"
        value={file}
        disabled={editing}
        aria-label="File"
        onValueChange={(f) => f && setFile(f as MemoryFile)}
        className="max-w-full overflow-x-auto scrollbar-none"
      >
        {MEMORY_FILES.map((f) => (
          <SegmentedControlItem key={f} value={f}>
            {f}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <div className="flex h-8 items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{ABOUT[file]}</p>
        {editing ? (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={draft === text}>
              Save
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setDraft(text)}>
            Edit
          </Button>
        )}
      </div>
      {editing ? (
        <Textarea
          autoFocus
          value={draft}
          aria-label={file}
          onChange={(e) => setDraft(e.target.value)}
          className="min-h-[26rem] font-mono text-xs leading-relaxed"
        />
      ) : (
        <Card className="gap-0 px-5 py-4">
          <Markdown className="max-w-[75ch]">{body}</Markdown>
        </Card>
      )}
    </div>
  );
}
