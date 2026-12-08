/**
 * Headless E2E demo (FR-22): post bounty -> 3 scouts on cassette -> snapshot -> settle -> audit MATCH.
 * Uses SimLedger when CHAIN_SIMULATE=true (default) so the show runs without Solana CLI.
 */
import path from "node:path";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import {
  answerHash,
  demoSpec,
  hashCanonical,
  scoreSubmissions,
  specHash,
  type Answer,
} from "@scout/shared";
import { CassetteStore, DataClient } from "@scout/data";
import {
  deepdiveStrategy,
  runScout,
  searchStrategy,
  trendingStrategy,
} from "@scout/agents";
import { SimLedger, fakePubkey } from "@scout/chain";

const ROOT = path.resolve(import.meta.dirname, "..");
const CASSETTE = path.join(ROOT, "cassette");
const DATA = path.join(ROOT, "data");
const BUNDLE_DIR = path.join(DATA, "bundles");

async function main() {
  if (!existsSync(path.join(CASSETTE, "responses.jsonl"))) {
    console.error("Cassette missing. Run: pnpm exec tsx scripts/seed-cassette.ts");
    process.exit(1);
  }

  mkdirSync(BUNDLE_DIR, { recursive: true });
  const store = await CassetteStore.load(CASSETTE);
  const asOf = store.meta.asOf;
  const spec = demoSpec(90);
  const sHash = specHash(spec);

  const poster = fakePubkey("demo-poster");
  const verifier = fakePubkey("demo-verifier");
  const scouts = [
    {
      id: "trending",
      name: "Trending",
      strategyId: "trending",
      strategy: trendingStrategy,
      pubkey: fakePubkey("scout-trending"),
    },
    {
      id: "search",
      name: "Search",
      strategyId: "search",
      strategy: searchStrategy,
      pubkey: fakePubkey("scout-search"),
    },
    {
      id: "deepdive",
      name: "Deep-dive",
      strategyId: "deepdive",
      strategy: deepdiveStrategy,
      pubkey: fakePubkey("scout-deepdive"),
    },
  ];

  const ledger = new SimLedger();
  ledger.initialize(verifier, 600);
  ledger.fund(poster, 1_000_000_000);

  const now = Math.floor(Date.parse(asOf) / 1000) - 100;
  const closesAt = now + 90;
  const { txSig: postTx, bounty } = ledger.postBounty({
    poster,
    specHash: sHash,
    k: spec.k,
    reward: 100_000_000,
    closesAt,
    now,
  });
  console.log(`[demo] posted bounty #${bounty.id} tx=${postTx.slice(0, 16)}…`);

  const data = new DataClient({ route: "cassette", cassette: store });
  const answers: Answer[] = [];
  const submissions = [];

  for (const scout of scouts) {
    const answer = await runScout(scout, {
      spec,
      bountyId: bounty.id,
      data,
      maxCalls: 40,
      asOf,
      createdAt: asOf,
    });
    const aHash = answerHash(answer);
    const { txSig, submission } = ledger.submit({
      bountyId: bounty.id,
      agent: scout.pubkey,
      answerHash: aHash,
      now: now + 10 + submissions.length,
    });
    console.log(
      `[demo] ${scout.name}: ${answer.candidates.length} candidates, submit tx=${txSig.slice(0, 16)}…`,
    );
    answers.push(answer);
    submissions.push({
      agent: scout.pubkey,
      answer,
      answerHash: aHash,
      slot: submission.slot,
      txSig,
    });
  }

  // Shared snapshot from cassette (verifier route = cassette in demo)
  const pools: Record<string, unknown> = {};
  const tokens: Record<string, unknown> = {};
  const union = new Map<string, { pool: string; token: string }>();
  for (const a of answers) {
    for (const c of a.candidates) {
      if (!union.has(c.pool)) union.set(c.pool, { pool: c.pool, token: c.token });
    }
  }
  for (const { pool, token } of union.values()) {
    const pRes = await data.get(`/onchain/networks/solana/pools/${pool}`, {
      include: "base_token,quote_token,dex",
    });
    pools[pool] = pRes.body;
    const tRes = await data.get(`/onchain/networks/solana/tokens/${token}/info`, {});
    tokens[token] = tRes.body;
  }

  const snapshot = { asOf, pools, tokens };
  const snapshotHash = hashCanonical(snapshot);
  const { result, resultHash, perSubmission } = scoreSubmissions({
    bountyId: bounty.id,
    spec,
    snapshot,
    snapshotHash,
    submissions,
  });

  const settleNow = closesAt + 1;
  const { txSig: settleTx } = ledger.settle({
    bountyId: bounty.id,
    authority: verifier,
    payoutBps: result.payoutBps,
    snapshotHash,
    resultHash,
    winner: result.winner,
    now: settleNow,
  });

  const bundle = {
    attribution:
      "Data provided by CoinGecko / On-chain data provided by GeckoTerminal. Verdicts are ours, not CoinGecko's.",
    mode: "REPLAY",
    spec,
    specHash: sHash,
    submissions: submissions.map((s) => ({
      agent: s.agent,
      answer: s.answer,
      answerHash: s.answerHash,
      slot: s.slot,
      txSig: s.txSig,
    })),
    snapshot,
    snapshotHash,
    verdicts: perSubmission.flatMap((p) =>
      p.verdicts.map((v) => ({ agent: p.agent, ...v })),
    ),
    result,
    resultHash,
    program: {
      id: ledger.state.programId,
      bountyId: bounty.id,
      settleTx,
      mode: "SIMULATED_ESCROW",
    },
  };

  const bundlePath = path.join(BUNDLE_DIR, `${bounty.id}.json`);
  writeFileSync(bundlePath, JSON.stringify(bundle, null, 2));
  ledger.save(path.join(DATA, "ledger.json"));

  console.log(`[demo] winner=${result.winner ?? "none"} payout_bps=${result.payoutBps}`);
  console.log(`[demo] settle tx=${settleTx.slice(0, 16)}…`);
  console.log(`[demo] bundle=${bundlePath}`);

  // inline audit
  const recomputedSpec = specHash(bundle.spec);
  const recomputedSnap = hashCanonical(bundle.snapshot);
  const recomputedResult = hashCanonical(bundle.result);
  const onchain = ledger.getBounty(bounty.id)!;
  const ok =
    recomputedSpec === bundle.specHash &&
    recomputedSnap === bundle.snapshotHash &&
    recomputedResult === bundle.resultHash &&
    onchain.specHash === bundle.specHash &&
    onchain.snapshotHash === bundle.snapshotHash &&
    onchain.resultHash === bundle.resultHash &&
    (onchain.winner ?? null) === (bundle.result.winner ?? null);

  if (!ok) {
    console.error("AUDIT MISMATCH");
    process.exit(1);
  }
  console.log("MATCH");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
