import path from "node:path";
import type { RunLogLine, Runtime } from "../../shared/types.ts";

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const objects = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const oneLine = (text: string, max = 160) => clip(text.replace(/\s+/g, " ").trim(), max);

function line(kind: RunLogLine["kind"], text: string): RunLogLine[] {
  // oxlint-disable-next-line no-control-regex -- strips terminal colours
  const clean = text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").trim();
  return clean ? [{ kind, text: clip(clean, 8000) }] : [];
}

/** Turns one line of agent output into zero or more log lines. */
export function readOutput(runtime: Runtime, home: string, raw: string): RunLogLine[] {
  if (!raw.trim()) return [];
  let event: unknown;
  try {
    event = JSON.parse(raw);
  } catch {
    return line("info", raw);
  }
  if (!isObject(event)) return [];
  if (runtime === "claude") return readClaude(event, home);
  return runtime === "opencode" ? readOpenCode(event, home) : readCodex(event, home);
}

function errorText(content: unknown): string {
  const text = typeof content === "string" ? content : objects(content).map((c) => str(c.text)).join("\n");
  return oneLine(text.replace(/<\/?tool_use_error>/g, ""), 400);
}

function readClaude(event: Json, home: string): RunLogLine[] {
  const content = isObject(event.message) ? event.message.content : undefined;
  if (event.type === "assistant") {
    return objects(content).flatMap((block) => {
      if (block.type === "text") return line("text", str(block.text));
      if (block.type === "tool_use") return line("tool", describeTool(str(block.name), block.input, home));
      return [];
    });
  }
  if (event.type === "user") {
    return objects(content)
      .filter((block) => block.type === "tool_result" && block.is_error === true)
      .flatMap((block) => line("error", errorText(block.content) || "A tool failed."));
  }
  // A good result only repeats the last message, which is already in the log.
  if (event.type === "result" && (event.is_error === true || str(event.subtype).startsWith("error"))) {
    const errors = Array.isArray(event.errors) ? event.errors.filter((e) => typeof e === "string").join("\n") : "";
    return line("error", str(event.result) || errors || `The run failed (${str(event.subtype).replaceAll("_", " ")}).`);
  }
  return [];
}

export function describeTool(name: string, input: unknown, home: string): string {
  const args = isObject(input) ? input : {};
  const file = () => {
    const p = str(args.file_path) || str(args.filePath) || str(args.notebook_path) || str(args.path);
    const relative = path.isAbsolute(p) ? path.relative(home, p) : p;
    return relative.startsWith("..") ? p : relative || "the home folder";
  };
  switch (name) {
    case "Bash":
      return oneLine(str(args.description) || str(args.command) || "Run a command");
    case "Read":
      return `Read ${file()}`;
    case "Write":
      return `Write ${file()}`;
    case "Edit":
    case "MultiEdit":
    case "NotebookEdit":
      return `Edit ${file()}`;
    case "Glob":
    case "Grep":
      return oneLine(`Search for ${str(args.pattern)}`);
    case "WebFetch":
      return oneLine(`Open ${str(args.url)}`);
    case "WebSearch":
      return oneLine(`Search the web for ${str(args.query)}`);
    case "Skill":
      return oneLine(`Use the ${str(args.skill) || str(args.name) || str(args.command)} skill`);
    case "Agent":
    case "Task":
      return oneLine(`Start a helper: ${str(args.description)}`);
    case "TodoWrite":
      return "Update its to-do list";
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  return mcp ? `${mcp[1]}: ${mcp[2].replaceAll("_", " ")}` : name;
}

const OPENCODE_TOOLS: Record<string, string> = {
  bash: "Bash",
  read: "Read",
  write: "Write",
  edit: "Edit",
  glob: "Glob",
  grep: "Grep",
  webfetch: "WebFetch",
  websearch: "WebSearch",
  skill: "Skill",
  task: "Task",
  todowrite: "TodoWrite",
  apply_patch: "Edit files",
};

/** Tool events arrive once, when the tool has finished. */
function readOpenCode(event: Json, home: string): RunLogLine[] {
  if (event.type === "error") {
    const error = isObject(event.error) ? event.error : {};
    const message = isObject(error.data) ? str(error.data.message) : "";
    return line("error", message || str(error.message) || str(error.name) || "The run failed.");
  }
  if (!isObject(event.part)) return [];
  if (event.type === "text") return line("text", str(event.part.text));
  if (event.type !== "tool_use" || !isObject(event.part.state)) return [];
  const name = str(event.part.tool);
  const { status, input, error } = event.part.state;
  const tool = line("tool", describeTool(OPENCODE_TOOLS[name] ?? name, input, home));
  return status === "error" ? [...tool, ...line("error", errorText(error) || "A tool failed.")] : tool;
}

function readCodex(event: Json, home: string): RunLogLine[] {
  if (event.type === "error") return line("error", str(event.message));
  if (event.type === "turn.failed") {
    return line("error", (isObject(event.error) && str(event.error.message)) || "The run failed.");
  }
  const started = event.type === "item.started";
  if ((!started && event.type !== "item.completed") || !isObject(event.item)) return [];
  const item = event.item;
  if (item.type === "command_execution") {
    // Codex wraps commands as: /bin/zsh -lc 'the command'
    const command = str(item.command).replace(/^\S*sh -l?c (['"]?)(.*)\1$/s, "$2");
    if (started) return line("tool", oneLine(command));
    if (item.status === "declined") return line("error", oneLine(`Not allowed: ${command}`));
    return item.status === "failed" ? line("error", oneLine(`Command failed: ${command}`)) : [];
  }
  if (started) return [];
  switch (item.type) {
    case "agent_message":
      return line("text", str(item.text));
    case "file_change":
      return objects(item.changes).flatMap((c) =>
        line("tool", describeTool(c.kind === "add" ? "Write" : "Edit", { file_path: c.path }, home)),
      );
    case "mcp_tool_call":
      return line(item.status === "failed" ? "error" : "tool", `${str(item.server)}: ${str(item.tool).replaceAll("_", " ")}`);
    case "web_search":
      return line("tool", oneLine(`Search the web for ${str(item.query)}`));
    case "error":
      return line("error", str(item.message));
  }
  return [];
}
