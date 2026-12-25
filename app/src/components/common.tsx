import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { OwnerSnapshot } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { attempt, api } from "@/lib/api";
import { waitingCount } from "@/lib/format";
import { cn } from "@/lib/utils";

type State = "running" | "waiting" | "paused" | "onboarding" | "active";

/** A live run is the most current fact, then anything blocked on the human. */
export function displayState(o: OwnerSnapshot): State {
  if (o.running) return "running";
  if (o.status === "paused") return "paused";
  if (waitingCount(o) > 0) return "waiting";
  return o.status;
}

const STATE = {
  running: { label: "Running", dot: "bg-info", badge: "info" },
  waiting: { label: "Waiting on you", dot: "bg-warning", badge: "warning" },
  paused: { label: "Paused", dot: "bg-muted-foreground/40", badge: "default" },
  onboarding: { label: "Setting up", dot: "bg-info", badge: "info" },
  active: { label: "Active", dot: "bg-success", badge: "success" },
} as const;

export function StatusDot({ owner }: { owner: OwnerSnapshot }) {
  const s = STATE[displayState(owner)];
  return (
    <span
      role="img"
      aria-label={s.label}
      className={cn("size-[7px] shrink-0 rounded-full", s.dot)}
    />
  );
}

export const stateLabel = (o: OwnerSnapshot) => STATE[displayState(o)].label;

export function StatusBadge({ owner }: { owner: OwnerSnapshot }) {
  const s = STATE[displayState(owner)];
  return <Badge variant={s.badge}>{s.label}</Badge>;
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 className="text-xs font-medium text-muted-foreground">{children}</h2>
      {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

/** Agent-written Markdown. Raw HTML stays off and images are not fetched. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div
      className={cn(
        "prose prose-sm max-w-none text-sm leading-relaxed prose-headings:font-semibold prose-h1:text-lg prose-h2:text-base prose-h3:text-sm prose-p:my-1.5 prose-code:font-medium prose-code:before:content-none prose-code:after:content-none prose-pre:bg-secondary prose-pre:text-foreground [&>:first-child]:mt-0 [&>:last-child]:mb-0",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ href, children }) => (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                if (href) void attempt(() => api.openExternal(href));
              }}
            >
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Label above value, used for the short fields of a bet, trial or change. */
export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm leading-relaxed text-foreground">{children}</dd>
    </div>
  );
}
