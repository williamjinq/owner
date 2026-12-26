// A forgiving line scanner for the Markdown files agents write. It knows just
// enough to ignore HTML comments and fenced code when looking for structure.

export interface Line {
  /** The line as written, without its line ending. */
  raw: string;
  /** The line with HTML comments removed. Code lines are left alone. */
  text: string;
  /** Offset of the line in the source, for edits in place. */
  start: number;
  /** Inside a fenced code block, so never structure. */
  code: boolean;
  /** Nothing but comment, so not part of any text. */
  comment: boolean;
}

export interface Heading {
  index: number;
  level: number;
  text: string;
}

const FENCE = /^\s*(?:[-*+]\s+)?(`{3,}|~{3,})([^`]*)$/s;

function closesFence(raw: string, fence: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length >= fence.length && trimmed === fence[0].repeat(trimmed.length);
}

export function scan(source: string): Line[] {
  const raws: { raw: string; start: number }[] = [];
  let offset = 0;
  for (const part of source.split("\n")) {
    raws.push({ raw: part.replace(/\r$/, ""), start: offset });
    offset += part.length + 1;
  }

  const lines: Line[] = [];
  let commentEnd = 0;
  let fenceEnd = -1;
  raws.forEach(({ raw, start }, i) => {
    if (i <= fenceEnd) {
      lines.push({ raw, text: raw, start, code: true, comment: false });
      return;
    }
    let text = "";
    let at = Math.max(0, commentEnd - start);
    while (at < raw.length) {
      const open = raw.indexOf("<!--", at);
      if (open < 0) break;
      const inInlineCode = (raw.slice(at, open).match(/`/g) ?? []).length % 2 === 1;
      const close = source.indexOf("-->", start + open + 4);
      if (inInlineCode || close < 0) {
        // An unclosed comment must not hide the rest of the file.
        text += raw.slice(at, open + 4);
        at = open + 4;
        continue;
      }
      text += raw.slice(at, open);
      commentEnd = close + 3;
      at = commentEnd - start;
    }
    text += raw.slice(at);
    if (i === 0) text = text.replace(/^\uFEFF/, "");

    const fence = FENCE.exec(text);
    if (fence) {
      // Same for an unclosed fence: treat it as ordinary text.
      for (let j = i + 1; j < raws.length; j++) {
        if (closesFence(raws[j].raw, fence[1])) {
          fenceEnd = j;
          break;
        }
      }
    }
    const comment = text.trim() === "" && raw.replace(/^\uFEFF/, "").trim() !== "";
    lines.push({ raw, text, start, code: fenceEnd >= i, comment });
  });
  return lines;
}

/** Only column 0 counts, which is why indenting user text keeps it harmless. */
export function headings(lines: Line[]): Heading[] {
  const found: Heading[] = [];
  lines.forEach((line, index) => {
    const m = line.code ? null : /^(#{1,6})(?:\s+(.*))?$/s.exec(line.text);
    if (m) found.push({ index, level: m[1].length, text: (m[2] ?? "").replace(/\s+#+\s*$/, "").trim() });
  });
  return found;
}

/** Lines under the first matching heading, or null when there is none. */
export function section(lines: Line[], title: RegExp, stopAtAnyHeading = false): Line[] | null {
  const all = headings(lines);
  const at = all.findIndex((h) => title.test(h.text));
  if (at < 0) return null;
  const end = all.slice(at + 1).find((h) => stopAtAnyHeading || h.level <= all[at].level);
  return lines.slice(all[at].index + 1, end ? end.index : lines.length);
}

export function indentOf(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (ch === " ") width += 1;
    else if (ch === "\t") width += 4;
    else break;
  }
  return width;
}

/**
 * Joins lines back into Markdown, without comments. Drops the indentation all
 * lines share or, when `indent` is given, up to that much from each line.
 */
export function body(lines: Line[], indent?: number): string {
  const kept = lines.filter((l) => !l.comment).map((l) => l.text.replace(/\s+$/, ""));
  const own = (t: string) => /^[ \t]*/.exec(t)![0].length;
  const shared = indent ?? kept.reduce((min, t) => (t === "" ? min : Math.min(min, own(t))), Infinity);
  return kept
    .map((t) => t.slice(Math.min(own(t), shared)))
    .join("\n")
    .replace(/^\n+/, "")
    .trimEnd();
}

const LABEL =
  /^([ \t]*)(?:[-*+][ \t]+)?(?:\*\*|__)?([A-Za-z][^:*_]{0,60}?)(?:\*\*|__)?[ \t]*:(?:\*\*|__)?/;

export interface FieldHit {
  /** Index into the lines given to readFields. */
  line: number;
  /** Offset in the raw line just after the colon, or -1 if it can't be edited. */
  valueAt: number;
  indent: number;
  value: string;
}

export interface Fields {
  /** Text before the first field. */
  prelude: string;
  hits: Map<string, FieldHit[]>;
  get(key: string): string;
}

/**
 * Reads `- Label: value` fields. A value runs until the next known label at the
 * same indentation, so nested lists and unknown labels stay in the text.
 */
export function readFields(lines: Line[], labels: Record<string, string>): Fields {
  const label = (line: Line) => {
    const m = line.code ? null : LABEL.exec(line.text);
    const name = m?.[2].toLowerCase().replace(/\s+/g, " ").trim() ?? "";
    if (!m || !Object.hasOwn(labels, name)) return null;
    return { key: labels[name], length: m[0].length, indent: indentOf(line.text) };
  };
  const starts: { line: number; key: string; length: number; indent: number }[] = [];
  lines.forEach((line, i) => {
    const found = label(line);
    if (found && found.indent <= (starts[0]?.indent ?? found.indent) + 1) starts.push({ line: i, ...found });
  });

  const hits = new Map<string, FieldHit[]>();
  starts.forEach((s, n) => {
    const first = lines[s.line];
    const rest = body(lines.slice(s.line + 1, starts[n + 1]?.line ?? lines.length), s.indent + 2);
    const value = `${first.text.slice(s.length).trim()}\n${rest}`.trim();
    const raw = LABEL.exec(first.raw);
    const hit = { line: s.line, valueAt: raw ? raw[0].length : -1, indent: s.indent, value };
    hits.set(s.key, [...(hits.get(s.key) ?? []), hit]);
  });
  return {
    prelude: body(lines.slice(0, starts[0]?.line ?? lines.length)).trim(),
    hits,
    get: (key) => hits.get(key)?.find((h) => h.value !== "")?.value ?? "",
  };
}

const BULLET = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+/;

/** Top-level list items as one string each, wrapped lines included. */
export function listItems(lines: Line[]): string[] {
  const items: string[][] = [];
  let base: number | null = null;
  for (const line of lines) {
    if (line.comment) continue;
    const bullet = line.code ? null : BULLET.exec(line.text);
    if (bullet && indentOf(line.text) <= (base ??= indentOf(line.text)) + 1) {
      items.push([line.text.slice(bullet[0].length).trim()]);
    } else if (items.length && line.text.trim() !== "" && !/^#{1,6}\s/.test(line.text)) {
      items[items.length - 1].push(line.text.trim());
    }
  }
  return items.map((parts) => parts.join(" ").trim()).filter(Boolean);
}
