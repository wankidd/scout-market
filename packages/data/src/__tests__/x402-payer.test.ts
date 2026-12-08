import { describe, expect, it } from "vitest";
import { createMockPayer } from "../x402-payer.js";
import {
  parsePaymentRequiredHeader,
  SpendBudget,
} from "../x402-policy.js";

const policy = {
  network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  payTo: "8XhngTRitTcUJMiaDJ6azw8GRSiFPpwhnmV3HYQLHUpL",
  maxPerCallBase: 5000,
  maxSpendBase: 200000,
};

describe("mock x402 payer", () => {
  it("records receipt under policy", async () => {
    const budget = new SpendBudget(200000);
    const payer = createMockPayer({
      policy,
      budget,
      payerPubkey: "ScoutMock1111111111111111111111111111111",
    });
    const header = Buffer.from(
      JSON.stringify({
        accepts: [
          {
            scheme: "exact",
            network: policy.network,
            asset: policy.asset,
            payTo: policy.payTo,
            amount: "5000",
          },
        ],
      }),
    ).toString("base64");
    const res = await payer(parsePaymentRequiredHeader(header));
    expect(res.payment.amountBase).toBe("5000");
    expect(res.payment.payTo).toBe(policy.payTo);
  });
});
