import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(import.meta.dirname, "..");

export async function buildElectron() {
  await build({
    absWorkingDir: root,
    entryPoints: { main: "electron/main.ts", preload: "electron/preload.ts" },
    outdir: "dist-electron",
    outExtension: { ".js": ".cjs" },
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node24",
    external: ["electron"],
    logLevel: "warning",
  });
}

// Pages loaded from disk have no response headers, so the policy goes in the
// page. Added only here because Vite's dev server needs inline scripts.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export function addPolicy(file) {
  const html = fs.readFileSync(file, "utf8");
  if (html.includes("Content-Security-Policy")) return;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`;
  const result = html.replace(/<head[^>]*>/i, (head) => `${head}\n    ${meta}`);
  if (result === html) throw new Error(`${file} has no <head>, so the content policy could not be added.`);
  fs.writeFileSync(file, result);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildElectron();
  // `pnpm build` runs Vite first.
  addPolicy(path.join(root, "dist/index.html"));
}
