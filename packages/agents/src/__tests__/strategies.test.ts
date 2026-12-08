import { describe, expect, it } from "vitest";
import { CassetteStore, cassetteKey, DataClient } from "@scout/data";
import { demoSpec } from "@scout/shared";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { searchStrategy } from "../strategies.js";
import { runScout } from "../runtime.js";

describe("strategies determinism", () => {
  it("same cassette yields byte-identical answers", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agent-"));
    const key = cassetteKey("GET", "/onchain/search/pools", {
      network: "solana",
      query: "pump",
      include: "base_token,quote_token,dex",
      page: "1",
    });
    const body = {
      data: [
        {
          id: "solana_pool1",
          attributes: {
            address: "pool1",
            reserve_in_usd: "60000",
            transactions: { h24: { buys: 200, sells: 150 } },
            pool_created_at: "2026-12-08T00:00:00.000Z",
          },
          relationships: {
            base_token: { data: { id: "solana_token1" } },
            dex: { data: { id: "pumpswap" } },
          },
        },
      ],
    };
    // seed empty store via append API
    const store = new CassetteStore(dir, {
      asOf: "2026-12-09T12:00:00.000Z",
      recordedBy: "test",
      routes: {},
    });
    // Fill all search terms to avoid CassetteMiss
    for (const term of ["pump", "cat", "dog", "ai", "sol", "meme", "inu"]) {
      const k = cassetteKey("GET", "/onchain/search/pools", {
        network: "solana",
        query: term,
        include: "base_token,quote_token,dex",
        page: "1",
      });
      store.append({
        key: k,
        route: "cassette",
        recordedAt: "2026-12-09T12:00:00.000Z",
        request: {
          path: "/onchain/search/pools",
          query: {
            network: "solana",
            query: term,
            include: "base_token,quote_token,dex",
            page: "1",
          },
        },
        status: 200,
        body: term === "pump" ? body : { data: [] },
        payment: null,
      });
    }
    void key;
    void writeFileSync;

    const make = () =>
      runScout(
        {
          id: "search",
          name: "Search",
          strategyId: "search",
          strategy: searchStrategy,
          pubkey: "Search111111111111111111111111111111111",
        },
        {
          spec: demoSpec(90),
          bountyId: 1,
          data: new DataClient({ route: "cassette", cassette: store }),
          maxCalls: 40,
          asOf: store.meta.asOf,
          createdAt: "2026-12-09T12:00:00.000Z",
        },
      );

    const a = await make();
    const b = await make();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
