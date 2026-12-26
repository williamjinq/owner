// The small part of YAML that GOAL.md uses: scalars, comments, and flat lists.

export type FrontMatter = Record<string, string | string[]>;

interface Block {
  /** Offsets of the text between the two `---` lines. */
  start: number;
  end: number;
  bodyStart: number;
}

function findBlock(source: string): Block | "none" | "unclosed" {
  const open = /^\uFEFF?---[ \t]*\r?\n/.exec(source);
  if (!open) return "none";
  const close = /^---[ \t]*\r?$/m;
  const rest = source.slice(open[0].length);
  const m = close.exec(rest);
  if (!m) return "unclosed";
  const end = open[0].length + m.index;
  const newline = source.indexOf("\n", end);
  return { start: open[0].length, end, bodyStart: newline < 0 ? source.length : newline + 1 };
}

/** Length of the value part of `value   # comment`, respecting quotes. */
function valueLength(text: string): number {
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\" && quote === '"') i++;
      else if (ch === quote) quote = "";
    } else if ((ch === '"' || ch === "'") && (i === 0 || /[\s,[]/.test(text[i - 1]))) {
      quote = ch;
    } else if (ch === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd().length;
    }
  }
  return text.trimEnd().length;
}

function unquote(text: string): string {
  const t = text.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    try {
      return String(JSON.parse(t));
    } catch {
      return t.slice(1, -1);
    }
  }
  if (t.length >= 2 && t.startsWith("'") && t.endsWith("'")) return t.slice(1, -1).replaceAll("''", "'");
  return t;
}

function inlineList(text: string): string[] {
  const parts: string[] = [];
  let quote = "";
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === "\\" && quote === '"') current += text[++i] ?? "";
      else if (ch === quote) quote = "";
    } else if ((ch === '"' || ch === "'") && current.trim() === "") {
      quote = ch;
      current += ch;
    } else if (ch === ",") {
      parts.push(current);
      current = "";
    } else current += ch;
  }
  parts.push(current);
  return parts.map(unquote).filter(Boolean);
}

export function parseFrontMatter(source: string): { data: FrontMatter; body: string; problem: string | null } {
  const block = findBlock(source);
  if (block === "none") return { data: {}, body: source, problem: "GOAL.md has no settings block at the top." };
  if (block === "unclosed") {
    return { data: {}, body: source, problem: "The settings block in GOAL.md is missing its closing ---." };
  }
  const data: FrontMatter = {};
  let listKey: string | null = null;
  for (const raw of source.slice(block.start, block.end).split("\n")) {
    const line = raw.replace(/\r$/, "");
    const item = /^\s*-\s+(.*)$/s.exec(line);
    if (item && listKey) {
      const value = unquote(item[1].slice(0, valueLength(item[1])));
      const list = data[listKey];
      if (value) data[listKey] = Array.isArray(list) ? [...list, value] : [value];
      continue;
    }
    const pair = /^([A-Za-z_][\w-]*)[ \t]*:(.*)$/s.exec(line);
    if (!pair) continue;
    const key = pair[1].toLowerCase();
    if (Object.hasOwn(data, key)) {
      // Edits change the first one, so reading has to use the first one too.
      listKey = null;
      continue;
    }
    const text = pair[2].trimStart();
    const value = text.slice(0, valueLength(text));
    listKey = value === "" ? key : null;
    data[key] = value.startsWith("[") ? inlineList(value.replace(/^\[|\]$/g, "")) : unquote(value);
  }
  return { data, body: source.slice(block.bodyStart), problem: null };
}

/** Quotes a string only when the plain form could be misread. */
export function scalar(value: string): string {
  const plain = /^[\p{L}\p{N}/~][\p{L}\p{N}/~ ._()&+@-]*$/u.test(value) && value.trim() === value;
  return plain && !/^(true|false|null|yes|no|on|off|~|[\d.]+)$/i.test(value) ? value : JSON.stringify(value);
}

/** Replaces one value and nothing else: comments and spacing stay as they are. */
export function setFrontMatterValue(source: string, key: string, value: string): string {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const block = findBlock(source);
  if (block === "unclosed") {
    throw new Error("The settings block in GOAL.md is missing its closing ---. Fix that first.");
  }
  if (block === "none") return `---${eol}${key}: ${value}${eol}---${eol}${eol}${source}`;

  const settings = source.slice(block.start, block.end);
  const m = new RegExp(`^${key}[ \\t]*:[ \\t]*`, "im").exec(settings);
  if (!m) return `${source.slice(0, block.end)}${key}: ${value}${eol}${source.slice(block.end)}`;
  const at = block.start + m.index + m[0].length;
  const lineEnd = source.indexOf("\n", at);
  const rest = source.slice(at, lineEnd).replace(/\r$/, "");
  const length = valueLength(rest);
  const before = /[ \t]$/.test(m[0]) ? "" : " ";
  const after = length === 0 && rest.startsWith("#") ? " " : "";
  return source.slice(0, at) + before + value + after + source.slice(at + length);
}
