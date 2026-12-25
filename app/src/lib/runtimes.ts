import { RUNTIMES } from "@shared/types";
import type { AppInfo, Runtime } from "@shared/types";
import claude from "@/assets/agents/claude-code.svg";
import codex from "@/assets/agents/codex.svg";
import opencode from "@/assets/agents/opencode.svg";

/** `limited` says what limited access means for this agent. */
export const RUNTIME: Record<Runtime, { label: string; logo: string; site: string; skills: string; limited: string }> = {
  claude: {
    label: "Claude Code",
    logo: claude,
    site: "https://claude.com/claude-code",
    skills: "~/.claude/skills",
    limited: "It edits files, and runs only the tools you allow below.",
  },
  codex: {
    label: "Codex",
    logo: codex,
    site: "https://developers.openai.com/codex",
    skills: "~/.agents/skills",
    limited: "It works inside its sandbox, which has no network access unless your Codex config allows it.",
  },
  opencode: {
    label: "OpenCode",
    logo: opencode,
    site: "https://opencode.ai",
    skills: "~/.agents/skills",
    limited: "It can edit only its own folder and repos, but has no sandbox: it still runs any command your OpenCode config allows.",
  },
};

/** Owners get full access unless the user limits them. */
export const FULL_ACCESS =
  "Full access: any command, no sandbox, no approval prompts. You can limit it in Settings.";

/** The agent to offer before the user picks one. */
export const firstInstalled = (info: AppInfo | null): Runtime =>
  RUNTIMES.find((r) => info?.runtimes[r].installed) ?? "claude";
