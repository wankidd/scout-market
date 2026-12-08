import { describe, expect, it } from "vitest";
import { SimLedger, fakePubkey } from "../sim-ledger.js";

describe("sim escrow (M2 mirror)", () => {
  it("happy path post/submit/settle 10000 bps", () => {
    const ledger = new SimLedger();
    const poster = fakePubkey("poster");
    const verifier = fakePubkey("verifier");
    const scoutA = fakePubkey("scoutA");
    const scoutB = fakePubkey("scoutB");
    ledger.initialize(verifier, 600);
    ledger.fund(poster, 1_000_000_000);
    const now = 1_000_000;
    const { bounty } = ledger.postBounty({
      poster,
      specHash: "aa".repeat(32),
      k: 2,
      reward: 100_000_000,
      closesAt: now + 90,
      now,
    });
    ledger.submit({
      bountyId: bounty.id,
      agent: scoutA,
      answerHash: "bb".repeat(32),
      now: now + 10,
    });
    ledger.submit({
      bountyId: bounty.id,
      agent: scoutB,
      answerHash: "cc".repeat(32),
      now: now + 11,
    });
    const { bounty: settled } = ledger.settle({
      bountyId: bounty.id,
      authority: verifier,
      payoutBps: 10_000,
      snapshotHash: "dd".repeat(32),
      resultHash: "ee".repeat(32),
      winner: scoutA,
      now: now + 100,
    });
    expect(settled.status).toBe(1);
    expect(ledger.balance(scoutA)).toBe(100_000_000);
    expect(ledger.balance(poster)).toBe(900_000_000);
  });

  it("partial 5000 splits exactly", () => {
    const ledger = new SimLedger();
    const poster = fakePubkey("poster");
    const verifier = fakePubkey("verifier");
    const scoutA = fakePubkey("scoutA");
    ledger.initialize(verifier, 600);
    ledger.fund(poster, 100_000_000);
    const now = 1_000_000;
    const { bounty } = ledger.postBounty({
      poster,
      specHash: "aa".repeat(32),
      k: 2,
      reward: 100_000_000,
      closesAt: now + 90,
      now,
    });
    ledger.submit({
      bountyId: bounty.id,
      agent: scoutA,
      answerHash: "bb".repeat(32),
      now: now + 10,
    });
    ledger.settle({
      bountyId: bounty.id,
      authority: verifier,
      payoutBps: 5_000,
      snapshotHash: "dd".repeat(32),
      resultHash: "ee".repeat(32),
      winner: scoutA,
      now: now + 100,
    });
    expect(ledger.balance(scoutA)).toBe(50_000_000);
    expect(ledger.balance(poster)).toBe(50_000_000);
  });

  it("reject settle before close and duplicate submit", () => {
    const ledger = new SimLedger();
    const poster = fakePubkey("poster");
    const verifier = fakePubkey("verifier");
    const scoutA = fakePubkey("scoutA");
    ledger.initialize(verifier, 600);
    ledger.fund(poster, 100_000_000);
    const now = 1_000_000;
    const { bounty } = ledger.postBounty({
      poster,
      specHash: "aa".repeat(32),
      k: 1,
      reward: 100_000_000,
      closesAt: now + 90,
      now,
    });
    ledger.submit({
      bountyId: bounty.id,
      agent: scoutA,
      answerHash: "bb".repeat(32),
      now: now + 10,
    });
    expect(() =>
      ledger.submit({
        bountyId: bounty.id,
        agent: scoutA,
        answerHash: "cc".repeat(32),
        now: now + 11,
      }),
    ).toThrow(/AlreadySubmitted/);
    expect(() =>
      ledger.settle({
        bountyId: bounty.id,
        authority: verifier,
        payoutBps: 0,
        snapshotHash: "dd".repeat(32),
        resultHash: "ee".repeat(32),
        now: now + 50,
      }),
    ).toThrow(/NotClosedYet/);
  });
});
