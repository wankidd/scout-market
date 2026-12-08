import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "keys");
mkdirSync(DIR, { recursive: true });

function writeKey(name: string) {
  const file = path.join(DIR, name);
  if (existsSync(file)) {
    console.log(`exists ${name}`);
    return;
  }
  // 64-byte ed25519-style placeholder array for offline sim; replace with solana-keygen for real chain
  const arr = Array.from(randomBytes(64));
  writeFileSync(file, JSON.stringify(arr));
  console.log(`wrote ${name}`);
}

for (const n of [
  "verifier.json",
  "poster.json",
  "scout-trending.json",
  "scout-search.json",
  "scout-deepdive.json",
]) {
  writeKey(n);
}
