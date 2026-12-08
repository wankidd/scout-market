import type { BountySpec } from "./schema.js";

/** Four composer presets (FR-02). */
export const PRESETS: Record<string, BountySpec> = {
  "fresh-depth": {
    v: 1,
    title: "Fresh depth pools under 72h with 25k reserve",
    network: "solana",
    k: 5,
    maxFails: 1,
    predicates: [
      { f: "pool.age_hours", op: "<=", v: 72 },
      { f: "pool.reserve_usd", op: ">=", v: 25000 },
      { f: "pool.h24_tx_count", op: ">=", v: 300 },
      { f: "token.mint_authority", op: "==", v: "no" },
      { f: "token.freeze_authority", op: "==", v: "no" },
      { f: "token.top10_pct", op: "<=", v: 45 },
    ],
    windowSec: 600,
    distinct: "token",
  },
  "active-micro": {
    v: 1,
    title: "Active micro-cap pools with volume and trades",
    network: "solana",
    k: 3,
    maxFails: 0,
    predicates: [
      { f: "pool.fdv_usd", op: "<=", v: 5000000 },
      { f: "pool.h24_volume_usd", op: ">=", v: 50000 },
      { f: "pool.h24_tx_count", op: ">=", v: 200 },
      { f: "pool.reserve_usd", op: ">=", v: 10000 },
    ],
    windowSec: 600,
    distinct: "token",
  },
  "clean-authorities": {
    v: 1,
    title: "Clean authorities with holder spread",
    network: "solana",
    k: 5,
    maxFails: 1,
    predicates: [
      { f: "token.mint_authority", op: "==", v: "no" },
      { f: "token.freeze_authority", op: "==", v: "no" },
      { f: "token.holder_count", op: ">=", v: 200 },
      { f: "token.top10_pct", op: "<=", v: 40 },
      { f: "pool.reserve_usd", op: ">=", v: 15000 },
    ],
    windowSec: 600,
    distinct: "token",
  },
  "post-launchpad": {
    v: 1,
    title: "Post-launchpad survivors on pumpswap and raydium",
    network: "solana",
    k: 4,
    maxFails: 1,
    predicates: [
      { f: "pool.dex", op: "in", v: ["pumpswap", "raydium", "raydium-launchlab"] },
      { f: "pool.age_hours", op: "<=", v: 168 },
      { f: "pool.reserve_usd", op: ">=", v: 20000 },
      { f: "token.mint_authority", op: "==", v: "no" },
      { f: "pool.h24_volume_usd", op: ">=", v: 25000 },
    ],
    windowSec: 600,
    distinct: "token",
  },
};

export function demoSpec(windowSec = 90): BountySpec {
  return {
    ...PRESETS["fresh-depth"]!,
    title: "Demo: five pools matching snapshot criteria",
    windowSec,
    k: 2,
    maxFails: 1,
  };
}
