// Compact pills with one highlight that slides to the open tab. A thin light
// under it uses the ring's colors.
import { useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export interface TabItem<T extends string> {
  id: T;
  icon: LucideIcon;
  count?: number;
}

export function TabBar<T extends string>({ items, value }: { items: TabItem<T>[]; value: T }) {
  const list = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  // The first placement should not slide in from the left edge.
  const [moved, setMoved] = useState(false);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const tab = el.querySelector<HTMLElement>('[data-state="active"]');
      if (tab) setBox({ x: tab.offsetLeft, w: tab.offsetWidth });
    };
    measure();
    const frame = requestAnimationFrame(() => setMoved(true));
    const ro = new ResizeObserver(measure);
    for (const child of el.children) ro.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [value]);

  return (
    <TabsPrimitive.List ref={list} className="relative flex items-center gap-0.5">
      {box && (
        <span
          aria-hidden
          style={{ transform: `translateX(${box.x}px)`, width: box.w }}
          className={cn(
            "absolute inset-y-0 left-0 rounded-md border border-white/10 bg-white/[0.075] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]",
            moved && "transition-[transform,width] duration-300 ease-out-quart motion-reduce:transition-none",
          )}
        >
          <span className="absolute inset-x-2 -bottom-px h-px bg-linear-to-r from-cold via-white to-hot" />
          <span className="absolute inset-x-2 -bottom-1 h-2 bg-linear-to-r from-cold to-hot opacity-45 blur-[5px]" />
        </span>
      )}
      {items.map(({ id, icon: Icon, count }) => (
        <TabsPrimitive.Trigger
          key={id}
          value={id}
          className="focus-ring group relative flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-foreground"
        >
          <Icon aria-hidden className="size-3.5 opacity-70 group-data-[state=active]:opacity-100" />
          {id}
          {!!count && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-hot px-1 text-[10px] font-semibold tabular-nums text-black">
              {count}
            </span>
          )}
        </TabsPrimitive.Trigger>
      ))}
    </TabsPrimitive.List>
  );
}
