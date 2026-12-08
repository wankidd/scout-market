import { describe, expect, it } from "vitest";
import { DataClient, stableBodySha256 } from "../client.js";
import { CassetteStore, cassetteKey } from "../cassette.js";
import {
  parsePaymentRequiredHeader,
  selectSolanaRequirement,
  SpendBudget,
} from "../x402-policy.js";
import { PolicyViolation } from "../types.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const policy = {
  network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  payTo: "8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL",
  maxPerCallBase: 5000,
  maxSpendBase: 200000,
};

describe("DataClient", () => {
  it("stable bodySha256", () => {
    const body = { a: 1, b: [2, 3] };
    expect(stableBodySha256(body)).toBe(stableBodySha256(body));
  });

  it("cassette hit and miss", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "cass-"));
    const store = new CassetteStore(dir, {
      asOf: "2026-12-09T00:00:00.000Z",
      recordedBy: "test",
      routes: {},
    });
    const key = cassetteKey("GET", "/onchain/search/pools", {
      network: "solana",
      query: "pump",
    });
    store.append({
      key,
      route: "cassette",
      recordedAt: "2026-12-09T00:00:00.000Z",
      request: { path: "/onchain/search/pools", query: { network: "solana", query: "pump" } },
      status: 200,
      body: { data: [] },
      payment: null,
    });
    const client = new DataClient({ route: "cassette", cassette: store });
    const res = await client.get("/onchain/search/pools", {
      network: "solana",
      query: "pump",
    });
    expect(res.status).toBe(200);
    await expect(
      client.get("/onchain/search/pools", { network: "solana", query: "missing" }),
    ).rejects.toThrow(/CassetteMiss/);
  });

  it("key route with mocked fetch", async () => {
    const fetchImpl = async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 });
    const client = new DataClient({
      route: "key",
      apiKey: "test-key",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const res = await client.get("/ping");
    expect(res.status).toBe(200);
    expect(res.evidence.route).toBe("key");
  });
});

describe("x402 policy FR-05", () => {
  it("refuses wrong payTo / amount", () => {
    const header = Buffer.from(
      JSON.stringify({
        accepts: [
          {
            scheme: "exact",
            network: policy.network,
            asset: policy.asset,
            payTo: "WrongAddress111111111111111111111111111",
            amount: "5000",
          },
        ],
      }),
    ).toString("base64");
    const reqs = parsePaymentRequiredHeader(header);
    const budget = new SpendBudget(200000);
    expect(() => selectSolanaRequirement(reqs, policy, budget)).toThrow(
      PolicyViolation,
    );

    const high = Buffer.from(
      JSON.stringify({
        accepts: [
          {
            scheme: "exact",
            network: policy.network,
            asset: policy.asset,
            payTo: policy.payTo,
            amount: "9000",
          },
        ],
      }),
    ).toString("base64");
    expect(() =>
      selectSolanaRequirement(parsePaymentRequiredHeader(high), policy, budget),
    ).toThrow(/X402_MAX_PER_CALL/);
  });
});
