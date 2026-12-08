/**
 * Idempotent devnet setup sketch: mint test USDC, init Config, airdrop, keygen.
 * Full Solana CLI path requires solana/anchor on PATH. Falls back to SimLedger + keygen.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { SimLedger, fakePubkey } from "@scout/chain";
import { mkdirSync } from "node:fs";

const ROOT = path.resolve(import.meta.dirname, "..");
mkdirSync(path.join(ROOT, "data"), { recursive: true });

console.log("[setup-devnet] ensuring keys…");
spawnSync(process.execPath, ["--import", "tsx", path.join(ROOT, "scripts/keygen.ts")], {
  stdio: "inherit",
  cwd: ROOT,
});

const hasSolana = spawnSync("solana", ["--version"], { encoding: "utf8" });
if (hasSolana.status !== 0) {
  console.log("[setup-devnet] solana CLI not found — writing simulated ledger state");
  const ledger = new SimLedger();
  const verifier = fakePubkey("demo-verifier");
  ledger.initialize(verifier, Number(process.env.SETTLE_GRACE_SECS ?? 600));
  ledger.fund(fakePubkey("demo-poster"), 1_000_000_000);
  ledger.save(path.join(ROOT, "data", "ledger.json"));
  console.log("[setup-devnet] CHAIN_SIMULATE path ready (data/ledger.json)");
  process.exit(0);
}

console.log("[setup-devnet] solana present — extend with mint + program deploy in Day 2 ops");
