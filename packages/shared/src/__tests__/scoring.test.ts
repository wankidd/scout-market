import { describe, expect, it } from "vitest";
import { scoreSubmissions } from "../scoring.js";
import { demoSpec } from "../presets.js";
import type { Answer } from "../schema.js";
import type { Snapshot } from "../predicates.js";

const snapshot: Snapshot = {
  asOf: "2026-12-09T12:00:00.000Z",
  pools: {
    poolA: {
      data: {
        attributes: {
          reserve_in_usd: "61200",
          fdv_usd: "1",
          volume_usd: { h24: "1" },
          transactions: { h24: { buys: 200, sells: 150 } },
          price_change_percentage: { h24: "0" },
          pool_created_at: "2026-12-08T00:00:00.000Z",
        },
        relationships: { dex: { data: { id: "pumpswap" } } },
      },
    },
    poolB: {
      data: {
        attributes: {
          reserve_in_usd: "40000",
          fdv_usd: "1",
          volume_usd: { h24: "1" },
          transactions: { h24: { buys: 200, sells: 150 } },
          price_change_percentage: { h24: "0" },
          pool_created_at: "2026-12-08T00:00:00.000Z",
        },
        relationships: { dex: { data: { id: "raydium" } } },
      },
    },
  },
  tokens: {
    tokenA: {
      data: {
        attributes: {
          mint_authority: "no",
          freeze_authority: "no",
          holders: { count: 1, distribution_percentage: { top_10: 40 } },
        },
      },
    },
    tokenB: {
      data: {
        attributes: {
          mint_authority: "no",
          freeze_authority: "no",
          holders: { count: 1, distribution_percentage: { top_10: 51.2 } },
        },
      },
    },
  },
};

function ans(agent: string, pools: { pool: string; token: string }[]): Answer {
  return {
    bountyId: 1,
    agent,
    strategy: "test",
    candidates: pools.map((p) => ({ ...p, note: "n" })),
    evidence: [],
    createdAt: "2026-12-09T12:00:00.000Z",
  };
}

describe("scoring FR-14", () => {
  it("picks earlier slot on equal fails", () => {
    const { result } = scoreSubmissions({
      bountyId: 1,
      spec: { ...demoSpec(), k: 1, maxFails: 1 },
      snapshot,
      snapshotHash: "abc",
      submissions: [
        {
          agent: "B",
          answer: ans("B", [{ pool: "poolA", token: "tokenA" }]),
          answerHash: "hB",
          slot: 20,
        },
        {
          agent: "A",
          answer: ans("A", [{ pool: "poolA", token: "tokenA" }]),
          answerHash: "hA",
          slot: 10,
        },
      ],
    });
    expect(result.winner).toBe("A");
    expect(result.payoutBps).toBe(10000);
  });

  it("partial payout when nobody fully eligible", () => {
    const { result } = scoreSubmissions({
      bountyId: 1,
      spec: { ...demoSpec(), k: 2, maxFails: 0 },
      snapshot,
      snapshotHash: "abc",
      submissions: [
        {
          agent: "A",
          answer: ans("A", [
            { pool: "poolA", token: "tokenA" },
            { pool: "poolB", token: "tokenB" },
          ]),
          answerHash: "hA",
          slot: 1,
        },
      ],
    });
    // 1 pass, 1 fail -> not eligible (maxFails 0); passes >= ceil(2/2)=1 but fails > maxFails so no partial either
    expect(result.winner).toBe(null);
    expect(result.payoutBps).toBe(0);
  });

  it("zero submissions refunds", () => {
    const { result } = scoreSubmissions({
      bountyId: 1,
      spec: demoSpec(),
      snapshot,
      snapshotHash: "abc",
      submissions: [],
    });
    expect(result.winner).toBe(null);
    expect(result.payoutBps).toBe(0);
  });
});
