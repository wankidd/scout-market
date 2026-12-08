/**
 * Seeds a deterministic demo cassette (FR-06). Bodies are synthetic but
 * shaped like CoinGecko on-chain responses so predicates evaluate; labelled REPLAY.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "cassette");
const AS_OF = "2026-12-09T12:00:00.000Z";
const CREATED = "2026-12-08T00:00:00.000Z"; // ~36h

function key(method: string, p: string, query: Record<string, string>): string {
  const sorted = Object.keys(query)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k]!)}`)
    .join("&");
  return createHash("sha256")
    .update(`${method.toUpperCase()} ${p}?${sorted}`)
    .digest("hex");
}

type PoolSpec = {
  id: string;
  reserve: string;
  buys: number;
  sells: number;
  dex: string;
  token: string;
  top10: number;
  mintAuth?: string;
  freezeAuth?: string;
  holders?: number;
};

const POOLS: PoolSpec[] = [
  {
    id: "poolPass1",
    reserve: "61200",
    buys: 220,
    sells: 180,
    dex: "pumpswap",
    token: "tokenPass1",
    top10: 41.2,
  },
  {
    id: "poolPass2",
    reserve: "48000",
    buys: 190,
    sells: 160,
    dex: "raydium",
    token: "tokenPass2",
    top10: 38.5,
  },
  {
    id: "poolMiss",
    reserve: "40000",
    buys: 200,
    sells: 150,
    dex: "pumpswap",
    token: "tokenMiss",
    top10: 51.2,
  },
  {
    id: "poolPass3",
    reserve: "55000",
    buys: 210,
    sells: 170,
    dex: "raydium-launchlab",
    token: "tokenPass3",
    top10: 42.0,
  },
  {
    id: "poolLow",
    reserve: "5000",
    buys: 20,
    sells: 10,
    dex: "meteora-dbc",
    token: "tokenLow",
    top10: 60,
  },
];

function poolBody(p: PoolSpec) {
  return {
    data: {
      id: `solana_${p.id}`,
      attributes: {
        address: p.id,
        reserve_in_usd: p.reserve,
        fdv_usd: "1500000",
        volume_usd: { h24: "90000" },
        transactions: { h24: { buys: p.buys, sells: p.sells } },
        price_change_percentage: { h24: "2.5" },
        pool_created_at: CREATED,
      },
      relationships: {
        dex: { data: { id: p.dex } },
        base_token: { data: { id: `solana_${p.token}` } },
      },
    },
  };
}

function tokenInfo(p: PoolSpec) {
  return {
    data: {
      id: `solana_${p.token}`,
      attributes: {
        gt_score: 70,
        mint_authority: p.mintAuth ?? "no",
        freeze_authority: p.freezeAuth ?? "no",
        holders: {
          count: p.holders ?? 800,
          distribution_percentage: { top_10: p.top10 },
        },
      },
    },
  };
}

function tokenData(p: PoolSpec) {
  return {
    data: {
      attributes: {
        total_reserve_in_usd: p.reserve,
        volume_usd: { h24: "90000" },
      },
    },
  };
}

const lines: string[] = [];

function add(
  route: string,
  p: string,
  query: Record<string, string>,
  status: number,
  body: unknown,
  payment: unknown = null,
) {
  lines.push(
    JSON.stringify({
      key: key("GET", p, query),
      route,
      recordedAt: AS_OF,
      request: { path: p, query },
      status,
      body,
      payment,
    }),
  );
}

// trending for all durations/pages
for (const duration of ["5m", "1h", "6h", "24h"]) {
  for (const page of [1, 2]) {
    const data = page === 1 ? POOLS.map((p) => poolBody(p).data) : [];
    add(
      "cassette",
      "/onchain/networks/solana/trending_pools",
      { duration, page: String(page), include: "base_token,quote_token,dex" },
      200,
      { data },
    );
  }
}

// search terms
for (const term of ["pump", "cat", "dog", "ai", "sol", "meme", "inu"]) {
  const data =
    term === "pump" || term === "sol"
      ? POOLS.filter((p) => p.id !== "poolLow").map((p) => poolBody(p).data)
      : term === "meme"
        ? [poolBody(POOLS[2]!).data]
        : [];
  add(
    "cassette",
    "/onchain/search/pools",
    {
      network: "solana",
      query: term,
      include: "base_token,quote_token,dex",
      page: "1",
    },
    200,
    { data },
  );
}

// deepdive token endpoints + verifier pool/token info
for (const p of POOLS) {
  add(
    "cassette",
    `/onchain/networks/solana/tokens/${p.token}`,
    { include: "top_pools" },
    200,
    tokenData(p),
  );
  add(
    "cassette",
    `/onchain/networks/solana/pools/${p.id}`,
    { include: "base_token,quote_token,dex" },
    200,
    poolBody(p),
  );
  add(
    "cassette",
    `/onchain/networks/solana/tokens/${p.token}/info`,
    {},
    200,
    tokenInfo(p),
  );
}

// sample recorded x402 receipt decoration (RECORDED — placeholder shape, not a live secret)
add(
  "x402",
  "/onchain/search/pools",
  {
    network: "solana",
    query: "recorded-sample",
    include: "base_token,quote_token,dex",
    page: "1",
  },
  200,
  { data: [poolBody(POOLS[0]!).data] },
  {
    network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
    tx: "RECORDED_PLACEHOLDER_PENDING_FUNDED_WALLETS",
    amountBase: "5000",
    payTo: "8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL",
    payer: "ScoutPendingFunding111111111111111111111",
  },
);

mkdirSync(DIR, { recursive: true });
writeFileSync(path.join(DIR, "responses.jsonl"), lines.join("\n") + "\n");
writeFileSync(
  path.join(DIR, "meta.json"),
  JSON.stringify(
    {
      asOf: AS_OF,
      recordedBy: "seed-cassette (synthetic REPLAY shapes for offline demo)",
      routes: {},
      note: "Replace with live CoinGecko recordings when Analyst key + wallets available. Never fabricate as live.",
    },
    null,
    2,
  ),
);
console.log(`Seeded ${lines.length} cassette entries -> ${DIR}`);
