import { describe, expect, it } from "vitest";
import { evaluate, type Snapshot } from "../predicates.js";
import { demoSpec } from "../presets.js";

function snap(overrides?: Partial<Snapshot>): Snapshot {
  const asOf = "2026-12-09T12:00:00.000Z";
  const created = "2026-12-08T00:00:00.000Z"; // 36h old
  return {
    asOf,
    pools: {
      poolA: {
        data: {
          attributes: {
            reserve_in_usd: "61200",
            fdv_usd: "1200000",
            volume_usd: { h24: "88000" },
            transactions: { h24: { buys: 200, sells: 150 } },
            price_change_percentage: { h24: "3.2" },
            pool_created_at: created,
          },
          relationships: {
            dex: { data: { id: "pumpswap" } },
            base_token: { data: { id: "solana_tokenA" } },
          },
        },
      },
      poolB: {
        data: {
          attributes: {
            reserve_in_usd: "40000",
            fdv_usd: "900000",
            volume_usd: { h24: "50000" },
            transactions: { h24: { buys: 180, sells: 140 } },
            price_change_percentage: { h24: "-1.1" },
            pool_created_at: created,
          },
          relationships: {
            dex: { data: { id: "raydium" } },
            base_token: { data: { id: "solana_tokenB" } },
          },
        },
      },
    },
    tokens: {
      tokenA: {
        data: {
          attributes: {
            gt_score: 72,
            mint_authority: "no",
            freeze_authority: "no",
            holders: { count: 900, distribution_percentage: { top_10: 41.2 } },
          },
        },
      },
      tokenB: {
        data: {
          attributes: {
            gt_score: 55,
            mint_authority: "no",
            freeze_authority: "no",
            holders: { count: 400, distribution_percentage: { top_10: 51.2 } },
          },
        },
      },
    },
    ...overrides,
  };
}

describe("predicate engine FR-13", () => {
  it("passes clean candidate", () => {
    const v = evaluate(demoSpec(), snap(), {
      pool: "poolA",
      token: "tokenA",
      note: "reserve 61.2k [e1]",
    });
    expect(v.pass).toBe(true);
    expect(v.cells.every((c) => c.ok === true)).toBe(true);
  });

  it("near-miss on top10 51.2 > 45", () => {
    const v = evaluate(demoSpec(), snap(), {
      pool: "poolB",
      token: "tokenB",
      note: "top10 miss [e2]",
    });
    expect(v.pass).toBe(false);
    const top = v.cells.find((c) => c.f === "token.top10_pct");
    expect(top?.ok).toBe(false);
    expect(top?.actual).toBe(51.2);
  });

  it("null actual yields unverifiable grey cell", () => {
    const s = snap();
    (s.tokens.tokenA as any).data.attributes.holders = null;
    const v = evaluate(demoSpec(), s, {
      pool: "poolA",
      token: "tokenA",
      note: "missing holders",
    });
    expect(v.pass).toBe(null);
    const top = v.cells.find((c) => c.f === "token.top10_pct");
    expect(top?.ok).toBe(null);
  });
});
