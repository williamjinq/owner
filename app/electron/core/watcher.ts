import fs from "node:fs";
import path from "node:path";
import { TEMP_SUFFIX } from "./files.ts";

interface Watch {
  watcher: fs.FSWatcher;
  /** The folder being watched, to notice when it was replaced. */
  inode: number;
}

const inodeOf = (dir: string) => fs.statSync(dir, { throwIfNoEntry: false })?.ino ?? null;

/** Reports changes in a set of folders, which may vanish and come back. */
export class HomeWatcher {
  private wanted = new Map<string, { recursive: boolean }>();
  private watches = new Map<string, Watch>();
  private pending: NodeJS.Timeout | null = null;
  private poll: NodeJS.Timeout | null = null;
  private onChange: () => void;
  private delayMs: number;

  constructor(onChange: () => void, delayMs = 200) {
    this.onChange = onChange;
    this.delayMs = delayMs;
  }

  /** `root` is watched only for homes appearing in it or leaving it. */
  sync(homes: string[], root: string): void {
    this.wanted.clear();
    this.wanted.set(root, { recursive: false });
    for (const home of homes) this.wanted.set(home, { recursive: true });
    this.refresh();
  }

  close(): void {
    this.wanted.clear();
    this.refresh();
    if (this.pending) clearTimeout(this.pending);
    this.pending = null;
  }

  /** Returns true when a folder appeared, vanished, or was replaced. */
  private refresh(): boolean {
    let changed = false;
    for (const [dir, watch] of this.watches) {
      if (this.wanted.has(dir) && inodeOf(dir) === watch.inode) continue;
      watch.watcher.close();
      this.watches.delete(dir);
      changed = true;
    }
    for (const [dir, options] of this.wanted) {
      if (this.watches.has(dir)) continue;
      const inode = inodeOf(dir);
      if (inode === null) continue;
      try {
        const watcher = fs.watch(dir, options, (_event, file) => {
          if (file && this.isNoise(file)) return;
          this.schedule();
        });
        watcher.on("error", () => {
          watcher.close();
          if (this.watches.get(dir)?.watcher === watcher) this.watches.delete(dir);
          this.schedule();
        });
        this.watches.set(dir, { watcher, inode });
        changed = true;
      } catch {
        // Gone again, or not readable. The poll below will retry.
      }
    }
    // Nothing announces that a missing folder is back, so look now and then.
    const missing = this.watches.size < this.wanted.size;
    if (missing && !this.poll) {
      this.poll = setInterval(() => {
        if (this.refresh()) this.schedule();
      }, 3000);
      this.poll.unref();
    } else if (!missing && this.poll) {
      clearInterval(this.poll);
      this.poll = null;
    }
    return changed;
  }

  private isNoise(file: string): boolean {
    return file.endsWith(TEMP_SUFFIX) || file.endsWith(".DS_Store") || /(^|\/)(\.git|node_modules)\//.test(file.split(path.sep).join("/"));
  }

  /** Fires once per burst, and keeps firing during a long one. */
  private schedule(): void {
    this.pending ??= setTimeout(() => {
      this.pending = null;
      this.refresh();
      this.onChange();
    }, this.delayMs);
  }
}
