import { ArrowUpRight, Check } from "lucide-react";
import { RUNTIMES } from "@shared/types";
import type { AppInfo, Runtime } from "@shared/types";
import { api, attempt } from "@/lib/api";
import { RUNTIME } from "@/lib/runtimes";
import { cn } from "@/lib/utils";

export function AgentLogo({ runtime, className }: { runtime: Runtime; className?: string }) {
  return (
    <img
      src={RUNTIME[runtime].logo}
      alt=""
      draggable={false}
      // OpenCode's tile is almost black, so it needs an edge on this background.
      className={cn("shrink-0", runtime === "opencode" && "rounded-[19%] ring-1 ring-white/25", className)}
    />
  );
}

/** Every supported agent, and whether it is on this computer. */
export function AgentPicker({
  info,
  value,
  onChange,
  className,
}: {
  info: AppInfo | null;
  value: Runtime;
  onChange: (runtime: Runtime) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Agent" className={cn("grid grid-cols-3 gap-2", className)}>
      {RUNTIMES.map((r) => {
        const { label, site } = RUNTIME[r];
        const found = info?.runtimes[r].installed;
        const chosen = found && r === value;
        return (
          <button
            key={r}
            type="button"
            aria-pressed={found ? chosen : undefined}
            onClick={() => (found ? onChange(r) : void attempt(() => api.openExternal(site)))}
            className={cn(
              "focus-ring flex min-w-0 items-center gap-3 rounded-lg border bg-card/80 px-3 py-2.5 text-left transition-colors",
              chosen ? "border-white/45" : "border-border hover:border-white/20",
            )}
          >
            <AgentLogo runtime={r} className={cn("size-7", !found && "opacity-50 grayscale")} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{label}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {!info ? (
                  "Looking"
                ) : found ? (
                  <>
                    <Check aria-hidden className="size-3 text-success" />
                    Found
                  </>
                ) : (
                  <>
                    Install
                    <ArrowUpRight aria-hidden className="size-3" />
                  </>
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
