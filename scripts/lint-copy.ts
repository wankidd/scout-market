import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { findBannedTerm } from "@scout/shared";

const ROOT = path.resolve(import.meta.dirname, "..");
const targets = [
  path.join(ROOT, "apps/web/app"),
  path.join(ROOT, "packages/shared/src/presets.ts"),
];

const SKIP_NAMES = new Set(["copy-lint.ts"]);

function walk(dir: string, out: string[] = []) {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    if (statSync(dir, { throwIfNoEntry: false })) out.push(dir);
    return out;
  }
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|md)$/.test(name) && !SKIP_NAMES.has(name)) out.push(p);
  }
  return out;
}

let failed = false;
for (const root of targets) {
  for (const file of walk(root)) {
    const text = readFileSync(file, "utf8");
    // Only lint quoted UI/prose strings roughly
    const strings = text.match(/["'`][^"'`]{3,}["'`]/g) ?? [];
    for (const s of strings) {
      // allow dex id "pump" mentions inside technical ids by skipping path-like
      if (s.includes("pumpswap") || s.includes("pool.dex")) continue;
      if (s.includes("BANNED") || s.includes("banned")) continue;
      const hit = findBannedTerm(s);
      if (hit) {
        console.error(`COPY_LINT_FAIL ${path.relative(ROOT, file)}: ${hit} in ${s}`);
        failed = true;
      }
    }
  }
}
if (failed) process.exit(1);
console.log("COPY_LINT_OK");
