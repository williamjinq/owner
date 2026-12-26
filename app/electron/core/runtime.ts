import fs from "node:fs";
import path from "node:path";
import type { Access, RunKind, Runtime } from "../../shared/types.ts";
import { canonical, isDirectory } from "./files.ts";

export const RUNTIME_NAMES: Record<Runtime, string> = {
  claude: "Claude Code",
  codex: "Codex",
  opencode: "OpenCode",
};

const INSTALL_HELP: Record<Runtime, string> = {
  claude: "Install it from claude.com/claude-code, then try again.",
  codex: "Install it with `brew install codex` or `npm install -g @openai/codex`, then try again.",
  opencode: "Install it from opencode.ai, then try again.",
};

/** nvm keeps one bin folder per Node version. Newest first. */
function nvmDirs(homeDir: string): string[] {
  const root = path.join(homeDir, ".nvm/versions/node");
  try {
    return fs
      .readdirSync(root)
      .filter((name) => /^v\d/.test(name))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((name) => path.join(root, name, "bin"));
  } catch {
    return [];
  }
}

/** Apps opened from the Dock get a bare PATH, so add where people install CLIs. */
export function usualDirs(homeDir: string): string[] {
  return [
    path.join(homeDir, ".local/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    path.join(homeDir, ".npm-global/bin"),
    path.join(homeDir, ".bun/bin"),
    path.join(homeDir, ".opencode/bin"),
    path.join(homeDir, ".claude/local"),
    path.join(homeDir, "Library/pnpm"),
    path.join(homeDir, ".volta/bin"),
    path.join(homeDir, ".local/share/mise/shims"),
    path.join(homeDir, ".local/share/fnm/aliases/default/bin"),
    ...nvmDirs(homeDir),
  ];
}

const SYSTEM_DIRS = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

export function searchPath(homeDir: string, envPath = ""): string[] {
  // A relative entry would let an owner's folder supply the binary.
  const dirs = [...envPath.split(path.delimiter), ...usualDirs(homeDir), ...SYSTEM_DIRS];
  return [...new Set(dirs.filter((d) => path.isAbsolute(d)))];
}

export function findBinary(name: string, dirs: string[]): string | null {
  for (const dir of dirs) {
    const file = path.join(dir, name);
    try {
      fs.accessSync(file, fs.constants.X_OK);
      if (fs.statSync(file).isFile()) return file;
    } catch {
      // Not here.
    }
  }
  return null;
}

export function requireRuntime(runtime: Runtime, dirs: string[]): string {
  const binary = findBinary(runtime, dirs);
  if (!binary) throw new Error(`${RUNTIME_NAMES[runtime]} was not found on this Mac. ${INSTALL_HELP[runtime]}`);
  return binary;
}

/** Tool rules follow a variadic flag, so one starting with "-" would become a flag. */
export function checkToolRules(rules: unknown): string[] {
  if (!Array.isArray(rules)) throw new Error("Allowed tools must be a list.");
  return rules.map((rule) => {
    const text = typeof rule === "string" ? rule.trim() : "";
    if (!/^[A-Za-z*][^\0\r\n]*$/.test(text)) {
      throw new Error(`"${String(rule)}" is not a tool rule. Use a form like Bash(git *) or WebFetch.`);
    }
    return text;
  });
}

export function runPrompt(home: string, kind: RunKind | "auto", scheduled = false): string {
  let prompt = `Use the owner skill. Run the owner at ${home}.`;
  if (kind !== "auto") prompt += ` Do a ${kind} run.`;
  // The protocol applies max_runs_per_day only to scheduled runs.
  if (scheduled) prompt += " This is a scheduled run, and no human is present.";
  return prompt;
}

export function onboardPrompt(home: string): string {
  return `Use the owner skill to onboard the owner at ${home}. I am here to answer your questions.`;
}

interface ArgsInput {
  prompt: string;
  home: string;
  access: Access;
  allowedTools: string[];
  /** Missing folders make Claude Code and Codex fail, so pass only ones that exist. */
  repos: string[];
}

/** What each agent calls running without approval prompts or a sandbox. */
const FULL_ACCESS: Record<Runtime, string> = {
  claude: "--dangerously-skip-permissions",
  codex: "--dangerously-bypass-approvals-and-sandbox",
  opencode: "--auto",
};

const claudeAccess = ({ access, allowedTools, repos }: ArgsInput) => [
  ...(access === "full" ? [FULL_ACCESS.claude] : []),
  // Both flags take every argument up to the next flag, so nothing may follow.
  ...(access === "limited" && allowedTools.length ? ["--allowedTools", ...checkToolRules(allowedTools)] : []),
  ...(repos.length ? ["--add-dir", ...repos] : []),
];
const codexAccess = ({ access, home, repos }: ArgsInput) =>
  access === "full"
    ? [FULL_ACCESS.codex, "--cd", home]
    : [...["--sandbox", "workspace-write", "--cd", home], ...repos.flatMap((repo) => ["--add-dir", repo])];
const openCodeAccess = ({ access }: ArgsInput) => (access === "full" ? [FULL_ACCESS.opencode] : []);

/** `json` streams events for the app to show; without it the log is plain text. */
export function runArgs(runtime: Runtime, input: ArgsInput, json: boolean): string[] {
  if (runtime === "claude") {
    return [
      ...["-p", input.prompt],
      ...(json ? ["--output-format", "stream-json", "--verbose"] : []),
      ...(input.access === "limited" ? ["--permission-mode", "acceptEdits"] : []),
      ...claudeAccess(input),
    ];
  }
  // OpenCode has no flag for extra folders: see runtimeEnv.
  if (runtime === "opencode") {
    return ["run", ...(json ? ["--format", "json"] : []), "--dir", input.home, ...openCodeAccess(input), input.prompt];
  }
  return ["exec", ...(json ? ["--json"] : []), "--skip-git-repo-check", ...codexAccess(input), input.prompt];
}

export function interactiveArgs(runtime: Runtime, input: ArgsInput): string[] {
  if (runtime === "claude") return [input.prompt, ...claudeAccess(input)];
  if (runtime === "opencode") return [input.home, ...openCodeAccess(input), "--prompt", input.prompt];
  return [...codexAccess(input), input.prompt];
}

/** With limited access, OpenCode refuses files outside its folder when nobody is there to ask, so
 *  allow the owner's repos. A policy the user set themselves is left alone. */
export function runtimeEnv(
  runtime: Runtime,
  { access, repos }: Pick<ArgsInput, "access" | "repos">,
  env: NodeJS.ProcessEnv = {},
): Record<string, string> {
  if (runtime !== "opencode" || access === "full" || !repos.length || env.OPENCODE_PERMISSION) return {};
  const folders = [...new Set(repos.flatMap((repo) => [repo, canonical(repo)]))];
  const allowed = Object.fromEntries(folders.map((folder) => [path.join(folder, "*"), "allow"]));
  return { OPENCODE_PERMISSION: JSON.stringify({ external_directory: allowed }) };
}

export function childEnv(env: NodeJS.ProcessEnv, dirs: string[]): NodeJS.ProcessEnv {
  const child: NodeJS.ProcessEnv = { ...env, PATH: dirs.join(path.delimiter) };
  // Leftovers from how this app was started would confuse the agent's own tools.
  for (const key of ["ELECTRON_RUN_AS_NODE", "NODE_OPTIONS", "VITE_DEV_SERVER_URL", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT"]) {
    delete child[key];
  }
  return child;
}

// ---- Skill install

export function skillPath(runtime: Runtime, skillsHome: string): string {
  return path.join(skillsHome, runtime === "claude" ? ".claude" : ".agents", "skills", "owner");
}

export function skillInstalled(runtime: Runtime, skillsHome: string): boolean {
  return fs.existsSync(path.join(skillPath(runtime, skillsHome), "SKILL.md"));
}

export function requireSkill(runtime: Runtime, skillsHome: string): void {
  if (skillInstalled(runtime, skillsHome)) return;
  throw new Error(`The owner skill is not installed for ${RUNTIME_NAMES[runtime]}. Install the skill, then try again.`);
}

function listFiles(dir: string): string[] {
  return fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => path.basename(f) !== ".DS_Store" && !isDirectory(path.join(dir, f)))
    .sort();
}

function sameTree(a: string, b: string): boolean {
  if (!isDirectory(b)) return false;
  const files = listFiles(a);
  if (files.join("\0") !== listFiles(b).join("\0")) return false;
  return files.every((f) => fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))));
}

export function installSkill(runtime: Runtime, skillsDir: string, skillsHome: string): void {
  const source = path.join(skillsDir, "owner");
  if (!fs.existsSync(path.join(source, "SKILL.md"))) throw new Error("This copy of the app is missing the owner skill.");
  const target = skillPath(runtime, skillsHome);
  if (fs.lstatSync(target, { throwIfNoEntry: false })) {
    if (sameTree(source, target)) return;
    throw new Error(
      `A different version of the owner skill is already at ${target}. Move or delete it, then install again.`,
    );
  }
  copyTree(source, target);
}

/** Copies through a temp folder, so a failed copy never looks like a finished one. */
export function copyTree(source: string, target: string): void {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = fs.mkdtempSync(path.join(path.dirname(target), ".owner-copy-"));
  try {
    const copy = path.join(temp, "copy");
    fs.cpSync(source, copy, { recursive: true, filter: (f) => path.basename(f) !== ".DS_Store" });
    fs.renameSync(copy, target);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
