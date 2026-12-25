import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Safe for any text, including quotes, spaces, `$`, and newlines. */
export function shellQuote(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

export function commandScript(home: string, command: string[], env: Record<string, string>): string {
  return `#!/bin/sh
# Opened by the Owner app. Deletes itself, then starts the agent.
rm -f -- "$0"
rmdir -- "$(dirname -- "$0")" 2>/dev/null
${Object.entries(env)
  .map(([name, value]) => `export ${name}=${shellQuote(value)}`)
  .join("\n")}
cd -- ${shellQuote(home)} || exit 1
exec ${command.map(shellQuote).join(" ")}
`;
}

export function writeCommandFile(script: string, tmp = os.tmpdir()): string {
  const dir = fs.mkdtempSync(path.join(tmp, "owner-onboard-"));
  const file = path.join(dir, "Set up owner.command");
  fs.writeFileSync(file, script, { mode: 0o700 });
  return file;
}
