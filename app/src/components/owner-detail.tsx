import { useState } from "react";
import {
  ChartSpline,
  ChevronDown,
  ChevronRight,
  FileText,
  FlaskConical,
  FolderOpen,
  History,
  Inbox as InboxIcon,
  MoreHorizontal,
  Pause,
  Play,
  SlidersHorizontal,
  Spline,
  Square,
  Terminal,
  Unlink,
  type LucideIcon,
} from "lucide-react";
import type { AppInfo, OwnerSnapshot, RunKind } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { api, attempt } from "@/lib/api";
import { waitingCount } from "@/lib/format";
import { StatusBadge } from "./common";
import { Experiments } from "./experiments";
import { Files } from "./files";
import { Inbox } from "./inbox";
import { Method } from "./method";
import { Overview } from "./overview";
import { Runs } from "./runs";
import { RUNTIME } from "@/lib/runtimes";
import { Settings } from "./settings";
import { TabBar } from "./tab-bar";

const TABS = ["Overview", "Experiments", "Method", "Inbox", "Runs", "Files", "Settings"] as const;
type Tab = (typeof TABS)[number];

const ICONS: Record<Tab, LucideIcon> = {
  Overview: ChartSpline,
  Experiments: FlaskConical,
  Method: Spline,
  Inbox: InboxIcon,
  Runs: History,
  Files: FileText,
  Settings: SlidersHorizontal,
};

export function OwnerDetail({
  owner,
  info,
  onInfo,
  onBack,
}: {
  owner: OwnerSnapshot;
  info: AppInfo | null;
  onInfo: () => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Overview");
  const waiting = waitingCount(owner);
  const runtime = info?.runtimes[owner.runner.runtime];
  const agent = RUNTIME[owner.runner.runtime].label;

  async function run(kind: RunKind | "auto") {
    if (await attempt(() => api.run(owner.home, kind))) setTab("Runs");
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => setTab(v as Tab)}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-0"
    >
      <header data-drag-region className="flex h-11 shrink-0 items-center gap-2 border-b border-border pl-2 pr-2.5">
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={onBack}>
          All owners
        </Button>
        <ChevronRight aria-hidden className="-mx-1 size-3.5 shrink-0 text-muted-foreground/60" />
        <h1 className="min-w-0 truncate text-sm font-medium" title={owner.name}>
          {owner.name}
        </h1>
        <StatusBadge owner={owner} />
        {owner.example && <Badge>Sample data</Badge>}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {owner.running ? (
            <Button size="sm" variant="outline" onClick={() => attempt(() => api.stop(owner.home))}>
              <Square className="size-3 fill-current" />
              Stop
            </Button>
          ) : (
            owner.status === "active" &&
            !owner.example && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="secondary">
                    <Play className="size-3.5" />
                    Run now
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => run("auto")}>Whatever is due</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => run("work")}>Work</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => run("review")}>Review</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon-sm" variant="ghost" aria-label="More">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={() => attempt(() => api.reveal(owner.home))}>
                <FolderOpen className="size-3.5" />
                Show in Finder
              </DropdownMenuItem>
              {owner.status !== "onboarding" && (
                <DropdownMenuItem
                  onSelect={() =>
                    attempt(() =>
                      api.setGoalSetting(owner.home, {
                        status: owner.status === "paused" ? "active" : "paused",
                      }),
                    )
                  }
                >
                  {owner.status === "paused" ? (
                    <Play className="size-3.5" />
                  ) : (
                    <Pause className="size-3.5" />
                  )}
                  {owner.status === "paused" ? "Resume" : "Pause"}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => attempt(() => api.remove(owner.home))}>
                <Unlink className="size-3.5" />
                Remove from app
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="flex h-11 shrink-0 items-center border-b border-border px-3">
        <TabBar
          value={tab}
          items={TABS.map((id) => ({ id, icon: ICONS[id], count: id === "Inbox" ? waiting : 0 }))}
        />
      </div>

      <div key={tab} className="scrollbar-slim min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-4">
        <div className="mx-auto max-w-6xl">
          {owner.problems.length > 0 && (
            <Card className="mb-4 gap-1 border-warning/40 px-4 py-3 text-sm">
              {owner.problems.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </Card>
          )}
          {owner.status === "onboarding" && !owner.example && (
            <Card className="mb-4 flex-row items-center gap-4 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Agree on the charter</p>
                <p className="mt-0.5 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                  {agent} studies the current state, asks its questions, and drafts the metric and
                  limits. Regular work starts after you approve them.
                </p>
              </div>
              {runtime?.installed && !runtime.skillInstalled ? (
                <Button
                  size="sm"
                  onClick={async () => {
                    if (await attempt(() => api.installSkill(owner.runner.runtime))) onInfo();
                  }}
                >
                  Install skill
                </Button>
              ) : (
                <Button size="sm" onClick={() => attempt(() => api.onboardInTerminal(owner.home))}>
                  <Terminal className="size-3.5" />
                  Open in Terminal
                </Button>
              )}
            </Card>
          )}
          <TabsContent value="Overview">
            <Overview owner={owner} agent={agent} onOpenInbox={() => setTab("Inbox")} />
          </TabsContent>
          <TabsContent value="Experiments">
            <Experiments owner={owner} />
          </TabsContent>
          <TabsContent value="Method">
            <Method owner={owner} />
          </TabsContent>
          <TabsContent value="Inbox">
            <Inbox owner={owner} />
          </TabsContent>
          <TabsContent value="Runs">
            <Runs owner={owner} />
          </TabsContent>
          <TabsContent value="Files">
            <Files owner={owner} />
          </TabsContent>
          <TabsContent value="Settings">
            <Settings owner={owner} info={info} onInfo={onInfo} />
          </TabsContent>
        </div>
      </div>
    </Tabs>
  );
}
