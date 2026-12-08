import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

/**
 * Prints scout mainnet USDC readiness. Blocks live x402 if below 0.20 USDC.
 * Without RPC/balances configured, reports NOT_FUNDED and exits 1 when X402_ENABLED.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const MIN = 0.2;

const paths = [
  "keys/scout-trending.json",
  "keys/scout-search.json",
  "keys/scout-deepdive.json",
];

let ok = true;
for (const rel of paths) {
  const p = path.join(ROOT, rel);
  const exists = existsSync(p);
  // Live balance lookup requires SOLANA_MAINNET_RPC_URL + real keypairs — not assumed here.
  const balance = exists ? null : null;
  const status =
    balance == null
      ? "UNKNOWN (fund wallets with ~2 USDC each before recorded x402 run)"
      : balance < MIN
        ? "BELOW_MIN"
        : "OK";
  if (balance == null || balance < MIN) ok = false;
  console.log(`${rel}: ${status}`);
}

if (process.env.X402_ENABLED === "true" && !ok) {
  console.error("fund-check refused live x402 route");
  process.exit(1);
}
console.log(ok ? "fund-check: ready or unchecked" : "fund-check: wallets need funding before live x402");
