import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { RUNTIMES } from "@shared/types";
import type { AppInfo, Runtime } from "@shared/types";
import { Button } from "@/components/ui/button";
import { firstInstalled, FULL_ACCESS } from "@/lib/runtimes";
import { Ring } from "@/loop/ring";
import { AgentLogo, AgentPicker } from "./agents";
import { createNote, OwnerForm, useOwnerDraft } from "./owner-form";

/** Shown until the app has an owner: choose an agent, then what it should own. */
export function Onboarding({
  info,
  onCreated,
  onOpenExamples,
  onAddFolder,
}: {
  info: AppInfo | null;
  onCreated: (home: string) => void;
  onOpenExamples: () => void;
  onAddFolder: () => void;
}) {
  const [step, setStep] = useState<"agent" | "owner">("agent");
  const [chosen, setChosen] = useState<Runtime | null>(null);
  const runtime = chosen ?? firstInstalled(info);
  const draft = useOwnerDraft("seo");
  const none = info !== null && !RUNTIMES.some((r) => info.runtimes[r].installed);
  const welcome = step === "agent";

  return (
    <main className="relative flex-1 overflow-hidden bg-stage">
      <Ring
        radius={welcome ? 0.15 : 0.1}
        x={welcome ? 0.77 : 0.93}
        y={welcome ? 0.33 : 0.14}
        echo={1}
        className="absolute inset-0 size-full"
      />
      {welcome ? (
        <div key="agent" className="step-in absolute bottom-0 left-0 w-full max-w-[720px] p-12">
          <h1 className="text-[56px] font-medium leading-[1.02] tracking-[-0.035em]">Make your agents owners</h1>
          <p className="mt-4 max-w-[48ch] text-base leading-relaxed text-muted-foreground">
            An owner works on one goal for weeks. It bets on each change, checks the result, and
            rewrites its own rules when they stop working.
          </p>
          <h2 className="mb-2 mt-8 text-sm font-medium">
            {none ? "Install one of these, then come back" : "Pick the agent that does the work"}
          </h2>
          <AgentPicker info={info} value={runtime} onChange={setChosen} />
          <p className="mt-2 min-h-4 text-xs text-muted-foreground">{!none && FULL_ACCESS}</p>
          <div className="mt-6 flex items-center gap-2.5">
            <Button size="lg" disabled={!info || none} onClick={() => setStep("owner")}>
              Create your first owner
            </Button>
            <Button size="lg" variant="outline" onClick={onOpenExamples}>
              Open the examples
            </Button>
            <Button size="lg" variant="ghost" className="text-muted-foreground" onClick={onAddFolder}>
              Add a folder
            </Button>
          </div>
        </div>
      ) : (
        <div key="owner" className="scrollbar-slim absolute inset-0 overflow-y-auto">
          <div className="step-in max-w-[860px] px-12 pb-8 pt-14">
            <Button size="sm" variant="ghost" className="-ml-2.5 text-muted-foreground" onClick={() => setStep("agent")}>
              <ArrowLeft className="size-3.5" />
              Back
            </Button>
            <h1 className="mb-5 mt-2 text-[36px] font-medium leading-[1.05] tracking-[-0.03em]">What should it own?</h1>
            <OwnerForm id="first-owner" draft={draft} onSubmit={() => void draft.create(info, runtime, onCreated)} />
            <div className="mt-6 flex items-center gap-4 border-t border-border pt-5">
              <AgentLogo runtime={runtime} className="size-6" />
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">{createNote(info, runtime)}</p>
              <Button type="submit" form="first-owner" size="lg" disabled={!draft.ready}>
                Create owner
              </Button>
            </div>
          </div>
        </div>
      )}
      <div data-drag-region className="absolute inset-x-0 top-0 h-12" />
    </main>
  );
}
