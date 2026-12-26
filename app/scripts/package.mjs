// Usage: node scripts/package.mjs [arch] (default arm64). Run `pnpm build` first.
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const icon = path.join(root, "build/icon.icns");
const extraResource = ["skills", "examples"].map((name) => path.join(root, "..", name));
for (const needed of [path.join(root, "dist/index.html"), path.join(root, "dist-electron/main.cjs"), ...extraResource]) {
  if (!fs.existsSync(needed)) throw new Error(`Missing ${needed}. Run \`pnpm build\` first.`);
}

const [folder] = await packager({
  dir: root,
  out: path.join(root, "release"),
  overwrite: true,
  name: "Owner",
  platform: "darwin",
  arch: process.argv[2] ?? "arm64",
  electronVersion: createRequire(import.meta.url)("electron/package.json").version,
  appBundleId: "dev.owner.app",
  appCategoryType: "public.app-category.productivity",
  ...(fs.existsSync(icon) ? { icon } : {}),
  extraResource,
  asar: true,
  // Everything is bundled, so ship only the built output and no node_modules.
  prune: false,
  ignore: (file) => file !== "" && !/^\/(package\.json|dist|dist-electron)(\/|$)/.test(file),
});

// No Developer ID. An ad-hoc signature still has to cover the changed bundle,
// or macOS calls a downloaded copy damaged.
const bundle = path.join(folder, "Owner.app");
execFileSync("codesign", ["--force", "--deep", "--sign", "-", bundle], { stdio: "inherit" });
console.log(bundle);
