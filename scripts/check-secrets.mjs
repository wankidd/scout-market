import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SKIP = new Set([
  "node_modules",
  ".git",
  "data",
  "keys",
  "target",
  ".next",
  "dist",
  ".anchor",
]);

const patterns = [
  { name: "x-cg- header/key", re: /x-cg-/i },
  { name: "api key assignment", re: /COINGECKO_API_KEY\s*=\s*['\"]?[a-zA-Z0-9_-]{16,}/ },
  { name: "base58 secret-ish", re: /\b[1-9A-HJ-NP-Za-km-z]{87,88}\b/ },
  { name: "keypair array", re: /\[\s*1\s*,\s*2\s*,/ },
];

const ALLOW = [
  path.join("scripts", "check-secrets.mjs"),
  path.join(".env.example"),
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|mjs|json|md|rs|toml|jsonl)$/.test(name)) out.push(p);
  }
  return out;
}

let failed = false;
for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file);
  if (ALLOW.some((a) => rel === a || rel.endsWith(a))) continue;
  if (rel.startsWith("cassette" + path.sep) && rel.endsWith(".jsonl")) {
    // cassette bodies must not contain secrets
  }
  const text = readFileSync(file, "utf8");
  for (const { name, re } of patterns) {
    if (re.test(text)) {
      // allow documented payTo / mint constants from PRD
      if (
        text.includes("8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL") &&
        name.includes("base58")
      ) {
        continue;
      }
      if (name.includes("base58") && /EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/.test(text)) {
        // USDC mint is public
        const withoutPublic = text
          .replaceAll("8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL", "")
          .replaceAll("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "")
          .replaceAll("ScoutMkt1111111111111111111111111111111111", "")
          .replaceAll("SimScoutMarket11111111111111111111111111111", "")
          .replaceAll("SimTestUsdc111111111111111111111111111111", "")
          .replaceAll("SimVerifier111111111111111111111111111111", "");
        if (!re.test(withoutPublic)) continue;
      }
      console.error(`SECRET_SCAN_FAIL ${rel}: ${name}`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}
console.log("SECRET_SCAN_OK");
