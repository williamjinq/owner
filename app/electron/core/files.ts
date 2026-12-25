import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const TEMP_SUFFIX = ".owner-tmp";

/** One spelling per folder, so the same home is never listed twice. */
export function canonical(p: string): string {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
}

export function isDirectory(p: string): boolean {
  return fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

/** Text of a file, or null when it does not exist. */
export function readText(file: string): string | null {
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error(`${path.basename(file)} could not be read.`);
  }
  return bytes.toString("utf8");
}

/**
 * Replaces a file through a temp file and rename, so a reader never sees half
 * of it. `check` runs last, just before the swap; return false to give up.
 */
export function writeAtomic(file: string, text: string, check: () => boolean = () => true): boolean {
  // Follow a symlink instead of replacing it with a plain file.
  const target = canonical(file);
  const mode = fs.statSync(target, { throwIfNoEntry: false })?.mode ?? 0o644;
  const temp = path.join(
    path.dirname(target),
    `.${path.basename(target)}.${randomBytes(6).toString("hex")}${TEMP_SUFFIX}`,
  );
  try {
    fs.writeFileSync(temp, text, { flag: "wx", mode: mode & 0o777 });
    if (!check()) return false;
    fs.renameSync(temp, target);
    return true;
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/**
 * Applies `edit` to the newest version of a file. A running agent may be
 * writing it too, so if it changed while we worked, start again from the new
 * text; `edit` throws when that no longer makes sense.
 */
export function editFile(file: string, edit: (text: string | null) => string): void {
  const name = path.basename(file);
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = readText(file);
    if (before?.includes("\uFFFD")) {
      throw new Error(`${name} is not plain UTF-8 text, so it can't be edited here without damage.`);
    }
    const after = edit(before);
    if (after === before) return;
    if (writeAtomic(file, after, () => readText(file) === before)) return;
  }
  throw new Error(`${name} keeps changing on disk. Try again in a moment.`);
}
