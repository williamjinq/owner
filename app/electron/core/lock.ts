import fs from "node:fs";
import path from "node:path";

/** From the protocol: an older lock belongs to a run that died. */
export const STALE_LOCK_MS = 6 * 60 * 60 * 1000;

export type LockState = "free" | "held" | "stale";

export function lockState(home: string, now = Date.now()): LockState {
  const stat = fs.lstatSync(path.join(home, ".lock"), { throwIfNoEntry: false });
  if (!stat) return "free";
  return now - stat.mtimeMs > STALE_LOCK_MS ? "stale" : "held";
}

/** Identifies one particular lock, so a newer one is never mistaken for it. */
export function lockId(home: string): string | null {
  const stat = fs.lstatSync(path.join(home, ".lock"), { throwIfNoEntry: false });
  return stat?.isDirectory() ? `${stat.ino}:${stat.birthtimeMs}` : null;
}

/** Removes that lock, and only while it is empty. */
export function releaseLock(home: string, id: string): boolean {
  if (lockId(home) !== id) return false;
  try {
    fs.rmdirSync(path.join(home, ".lock"));
    return true;
  } catch {
    return false;
  }
}
