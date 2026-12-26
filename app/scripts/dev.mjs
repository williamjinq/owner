import electron from "electron";
import { spawn } from "node:child_process";
import path from "node:path";
import { createServer } from "vite";
import { buildElectron } from "./build-electron.mjs";

const root = path.join(import.meta.dirname, "..");
await buildElectron();
const server = await createServer({ root });
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error("Vite did not report a local address.");
console.log(`Window served from ${url}`);

const child = spawn(electron, [root], { stdio: "inherit", env: { ...process.env, VITE_DEV_SERVER_URL: url } });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
