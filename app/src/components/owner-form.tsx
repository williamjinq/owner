import { useState } from "react";
import { FolderPlus, X } from "lucide-react";
import type { AppInfo, Runtime } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, attempt } from "@/lib/api";
import { shortPath } from "@/lib/format";
import { RUNTIME } from "@/lib/runtimes";
import { TEMPLATES } from "@/lib/templates";
import { cn } from "@/lib/utils";

type Text = { name: string; goal: string };

/** What the user has written so far. Each template keeps its own text, so
 *  looking at another one never loses an edit. */
export function useOwnerDraft(first: string) {
  const [template, setTemplate] = useState(first);
  const [texts, setTexts] = useState<Record<string, Text>>({});
  const [repos, setRepos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { name, goal } = texts[template] ?? TEMPLATES.find((t) => t.id === template)!;

  return {
    template,
    setTemplate,
    name,
    goal,
    write: (patch: Partial<Text>) => setTexts({ ...texts, [template]: { name, goal, ...patch } }),
    repos,
    setRepos,
    ready: !busy && !!name.trim() && !!goal.trim(),
    async create(info: AppInfo | null, runtime: Runtime, onCreated: (home: string) => void) {
      setBusy(true);
      await attempt(async () => {
        // First, so a failure here leaves no half-made owner behind.
        const agent = info?.runtimes[runtime];
        if (agent?.installed && !agent.skillInstalled) await api.installSkill(runtime);
        const home = await api.create({ name: name.trim(), goal: goal.trim(), repos, runtime });
        setTexts({});
        setRepos([]);
        setTemplate(first);
        onCreated(home);
      });
      setBusy(false);
    },
  };
}

export type OwnerDraft = ReturnType<typeof useOwnerDraft>;

/** What pressing Create does, including the part outside the owner's folder. */
export function createNote(info: AppInfo | null, runtime: Runtime): string {
  const { label, skills } = RUNTIME[runtime];
  const agent = info?.runtimes[runtime];
  const folder = `Creates a folder in ${shortPath(info?.defaultRoot ?? "~/owners")}`;
  return agent?.installed && !agent.skillInstalled
    ? `${folder} and adds the owner skill for ${label} to ${skills}.`
    : `${folder}.`;
}

export function OwnerForm({ id, draft, onSubmit }: { id: string; draft: OwnerDraft; onSubmit: () => void }) {
  const { template, setTemplate, name, goal, write, repos, setRepos } = draft;
  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start gap-6">
      <div role="group" aria-label="Template" className="grid gap-px">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === template}
            onClick={() => setTemplate(t.id)}
            className={cn(
              "focus-ring-inset flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
              t.id === template ? "bg-white/[0.09]" : "hover:bg-white/[0.045]",
            )}
          >
            <t.icon
              aria-hidden
              className={cn("size-4 shrink-0", t.id === template ? "text-hot" : "text-muted-foreground")}
            />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{t.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{t.about}</span>
            </span>
          </button>
        ))}
      </div>
      <form
        id={id}
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.ready) onSubmit();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            value={name}
            onChange={(e) => write({ name: e.target.value })}
            placeholder="Checkout speed"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-goal`}>Goal</Label>
          <Textarea
            id={`${id}-goal`}
            value={goal}
            onChange={(e) => write({ goal: e.target.value })}
            placeholder="Cut the time it takes to load the checkout page on a phone."
            className="min-h-28"
          />
          <p className="text-xs text-muted-foreground">
            Rough is fine. You agree on the exact metric and limits with the agent next.
          </p>
        </div>
        <div className="grid justify-items-start gap-1.5">
          <Label>Repos it works in</Label>
          {repos.map((r) => (
            <div key={r} className="flex w-full items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate" title={r}>
                {shortPath(r)}
              </span>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Remove ${shortPath(r)}`}
                onClick={() => setRepos(repos.filter((x) => x !== r))}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              attempt(async () => {
                const dir = await api.pickFolder();
                if (dir) setRepos((l) => (l.includes(dir) ? l : [...l, dir]));
              })
            }
          >
            <FolderPlus className="size-3.5" />
            Add folder
          </Button>
        </div>
      </form>
    </div>
  );
}
