import { hashCanonical } from "./canonical.js";
import { evaluate, type Snapshot, type Verdict } from "./predicates.js";
import type { Answer, BountySpec } from "./schema.js";

export type SubmissionInput = {
  agent: string;
  answer: Answer;
  answerHash: string;
  slot: number;
  txSig?: string;
};

export type PerSubmission = {
  agent: string;
  passes: number;
  fails: number;
  unverifiable: number;
  rank: number | null;
  verdicts: Verdict[];
};

export type Result = {
  bountyId: number;
  winner: string | null;
  payoutBps: number;
  snapshotHash: string;
  perSubmission: Omit<PerSubmission, "verdicts">[];
};

export function scoreSubmissions(args: {
  bountyId: number;
  spec: BountySpec;
  snapshot: Snapshot;
  snapshotHash: string;
  submissions: SubmissionInput[];
}): { result: Result; resultHash: string; perSubmission: PerSubmission[] } {
  const { bountyId, spec, snapshot, snapshotHash, submissions } = args;

  const scored: PerSubmission[] = submissions.map((sub) => {
    const seen = new Set<string>();
    const verdicts: Verdict[] = [];
    let passes = 0;
    let fails = 0;
    let unverifiable = 0;

    for (const c of sub.answer.candidates) {
      const key = c.token;
      if (seen.has(key)) continue;
      seen.add(key);
      const v = evaluate(spec, snapshot, c);
      verdicts.push(v);
      if (v.pass === true) passes += 1;
      else if (v.pass === false) fails += 1;
      else unverifiable += 1;
    }

    return {
      agent: sub.agent,
      passes,
      fails,
      unverifiable,
      rank: null,
      verdicts,
    };
  });

  const eligible = scored
    .map((s, i) => ({ s, i, slot: submissions[i]!.slot }))
    .filter(({ s }) => s.passes >= spec.k && s.fails <= spec.maxFails)
    .sort((a, b) => {
      if (a.s.fails !== b.s.fails) return a.s.fails - b.s.fails;
      if (a.slot !== b.slot) return a.slot - b.slot;
      return a.s.agent.localeCompare(b.s.agent);
    });

  let winner: string | null = null;
  let payoutBps = 0;

  if (eligible.length > 0) {
    winner = eligible[0]!.s.agent;
    payoutBps = 10_000;
  } else {
    const partial = scored
      .map((s, i) => ({ s, i, slot: submissions[i]!.slot }))
      .filter(
        ({ s }) =>
          s.passes >= Math.ceil(spec.k / 2) && s.fails <= spec.maxFails,
      )
      .sort((a, b) => {
        if (b.s.passes !== a.s.passes) return b.s.passes - a.s.passes;
        if (a.s.fails !== b.s.fails) return a.s.fails - b.s.fails;
        if (a.slot !== b.slot) return a.slot - b.slot;
        return a.s.agent.localeCompare(b.s.agent);
      });
    if (partial.length > 0) {
      winner = partial[0]!.s.agent;
      payoutBps = 5_000;
    }
  }

  const ranked = [...scored].sort((a, b) => {
    if (b.passes !== a.passes) return b.passes - a.passes;
    if (a.fails !== b.fails) return a.fails - b.fails;
    return a.agent.localeCompare(b.agent);
  });
  ranked.forEach((s, idx) => {
    s.rank = idx + 1;
  });

  const result: Result = {
    bountyId,
    winner,
    payoutBps,
    snapshotHash,
    perSubmission: scored.map(({ agent, passes, fails, unverifiable, rank }) => ({
      agent,
      passes,
      fails,
      unverifiable,
      rank,
    })),
  };

  return { result, resultHash: hashCanonical(result), perSubmission: scored };
}
