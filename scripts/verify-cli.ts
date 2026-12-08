/**
 * Offline audit CLI (FR-17): pnpm verify <bountyId|bundle.json>
 */
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import {
  answerHash,
  hashCanonical,
  scoreSubmissions,
  specHash,
  type Answer,
} from "@scout/shared";
import { SimLedger } from "@scout/chain";

const ROOT = path.resolve(import.meta.dirname, "..");

function loadBundle(arg: string): any {
  if (arg.endsWith(".json") && existsSync(arg)) {
    return JSON.parse(readFileSync(arg, "utf8"));
  }
  const p = path.join(ROOT, "data", "bundles", `${arg}.json`);
  if (!existsSync(p)) {
    throw new Error(`bundle not found: ${arg}`);
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error("Usage: pnpm verify <bountyId|bundle.json>");
    process.exit(2);
  }
  const bundle = loadBundle(arg);

  const sHash = specHash(bundle.spec);
  if (sHash !== bundle.specHash) {
    console.error("MISMATCH spec_hash");
    process.exit(1);
  }

  for (const sub of bundle.submissions ?? []) {
    const h = answerHash(sub.answer as Answer);
    if (h !== sub.answerHash) {
      console.error(`MISMATCH answer_hash for ${sub.agent}`);
      process.exit(1);
    }
  }

  const snapHash = hashCanonical(bundle.snapshot);
  if (snapHash !== bundle.snapshotHash) {
    console.error("MISMATCH snapshot_hash");
    process.exit(1);
  }

  const { result, resultHash } = scoreSubmissions({
    bountyId: bundle.result.bountyId,
    spec: bundle.spec,
    snapshot: bundle.snapshot,
    snapshotHash: snapHash,
    submissions: (bundle.submissions ?? []).map((s: any) => ({
      agent: s.agent,
      answer: s.answer,
      answerHash: s.answerHash,
      slot: s.slot,
    })),
  });

  if (resultHash !== bundle.resultHash) {
    console.error("MISMATCH result_hash");
    process.exit(1);
  }
  if (result.winner !== bundle.result.winner || result.payoutBps !== bundle.result.payoutBps) {
    console.error("MISMATCH result fields");
    process.exit(1);
  }

  const ledgerPath = path.join(ROOT, "data", "ledger.json");
  if (existsSync(ledgerPath) && bundle.program?.bountyId != null) {
    const ledger = SimLedger.load(ledgerPath);
    const onchain = ledger.getBounty(bundle.program.bountyId);
    if (!onchain) {
      console.error("MISMATCH onchain bounty missing");
      process.exit(1);
    }
    if (onchain.specHash !== bundle.specHash) {
      console.error("MISMATCH onchain spec_hash");
      process.exit(1);
    }
    if (onchain.snapshotHash !== bundle.snapshotHash) {
      console.error("MISMATCH onchain snapshot_hash");
      process.exit(1);
    }
    if (onchain.resultHash !== bundle.resultHash) {
      console.error("MISMATCH onchain result_hash");
      process.exit(1);
    }
    const w = onchain.winner && onchain.winner.length ? onchain.winner : null;
    if (w !== (bundle.result.winner ?? null)) {
      console.error("MISMATCH onchain winner");
      process.exit(1);
    }
  }

  console.log("MATCH");
  console.log(`spec_hash=${sHash}`);
  console.log(`snapshot_hash=${snapHash}`);
  console.log(`result_hash=${resultHash}`);
  console.log(`winner=${result.winner ?? "none"} payout_bps=${result.payoutBps}`);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
