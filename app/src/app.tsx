import { useCallback, useEffect, useState } from "react";
import { LayoutGrid, Plus } from "lucide-react";
import type { AppInfo, OwnerSnapshot } from "@shared/types";
import { StatusDot } from "@/components/common";
import { Gallery } from "@/components/gallery";
import { NewOwner } from "@/components/new-owner";
import { Onboarding } from "@/components/onboarding";
import { OwnerDetail } from "@/components/owner-detail";
import { Button } from "@/components/ui/button";
import { api, attempt } from "@/lib/api";
import { waitingCount } from "@/lib/format";
import { cn } from "@/lib/utils";

export function App() {
  const [owners, setOwners] = useState<OwnerSnapshot[] | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadInfo = useCallback(() => void attempt(async () => setInfo(await api.info())), []);

  useEffect(() => {
    let latest = 0;
    const load = () =>
      attempt(async () => {
        const mine = ++latest;
        const list = await api.list();
        if (mine === latest) setOwners(list);
      });
    void load();
    loadInfo();
    const off = api.onChange(() => {
      void load();
      loadInfo();
    });
    // Relative times and the next run move on even when no file changes.
    const tick = setInterval(load, 60_000);
    // Someone may have just installed an agent in another window.
    window.addEventListener("focus", loadInfo);
    return () => {
      off();
      window.removeEventListener("focus", loadInfo);
      clearInterval(tick);
    };
  }, [loadInfo]);

  if (!owners) return null;
  // Nothing selected shows every owner.
  const owner = owners.find((o) => o.home === selected);

  const addExisting = () =>
    attempt(async () => {
      const home = await api.addExisting();
      if (home) setSelected(home);
    });
  const openExamples = () => attempt(() => api.openExamples());

  return (
    <div className="flex h-full bg-sidebar">
      {owners.length ? (
        <>
          <aside className="flex w-[212px] shrink-0 flex-col">
            <div data-drag-region className="flex h-[52px] shrink-0 items-center justify-end pr-2">
              <Button size="icon-xs" variant="ghost" aria-label="New owner" title="New owner" onClick={() => setCreating(true)}>
                <Plus className="size-4" />
              </Button>
            </div>
            <nav className="scrollbar-slim flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-2">
              <NavItem active={!owner} onClick={() => setSelected(null)}>
                <LayoutGrid aria-hidden className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">All owners</span>
              </NavItem>
              <h2 className="px-2 pb-1 pt-4 text-2xs font-medium text-muted-foreground">Owners</h2>
              {owners.map((o) => {
                const waiting = waitingCount(o);
                return (
                  <NavItem key={o.home} active={o === owner} onClick={() => setSelected(o.home)}>
                    <span className="flex w-3.5 shrink-0 justify-center">
                      <StatusDot owner={o} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{o.name}</span>
                    {waiting > 0 && <span className="text-xs tabular-nums text-hot">{waiting}</span>}
                  </NavItem>
                );
              })}
            </nav>
          </aside>
          <main className="my-2 mr-2 flex min-w-0 flex-1 overflow-hidden rounded-lg border border-border bg-background">
            {owner ? (
              <OwnerDetail
                key={owner.home}
                owner={owner}
                info={info}
                onInfo={loadInfo}
                onBack={() => setSelected(null)}
              />
            ) : (
              <Gallery owners={owners} onOpen={setSelected} onNew={() => setCreating(true)} onAdd={addExisting} />
            )}
          </main>
        </>
      ) : (
        <Onboarding
          info={info}
          onCreated={setSelected}
          onOpenExamples={openExamples}
          onAddFolder={addExisting}
        />
      )}
      <NewOwner
        open={creating}
        onOpenChange={setCreating}
        info={info}
        onCreated={(home) => {
          setCreating(false);
          setSelected(home);
        }}
      />
    </div>
  );
}

function NavItem({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "focus-ring-inset flex h-7 shrink-0 items-center gap-2 rounded-md px-2 text-left text-sm transition-colors",
        active ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:bg-white/[0.045] hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
