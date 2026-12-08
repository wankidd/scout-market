import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export type BountyStatus = 0 | 1 | 2 | 3; // open, settled, refunded, cancelled

export type SimBounty = {
  id: number;
  poster: string;
  vault: string;
  reward: number;
  specHash: string;
  k: number;
  closesAt: number;
  status: BountyStatus;
  winner: string | null;
  payout: number;
  snapshotHash: string | null;
  resultHash: string | null;
  submissions: number;
  createdAt: number;
  settledAt: number | null;
};

export type SimSubmission = {
  bountyId: number;
  agent: string;
  answerHash: string;
  submittedAt: number;
  slot: number;
  txSig: string;
};

export type SimAgent = {
  agent: string;
  submissions: number;
  wins: number;
  totalWon: number;
};

export type SimState = {
  programId: string;
  mint: string;
  authority: string;
  settleGraceSecs: number;
  bountyCounter: number;
  balances: Record<string, number>;
  bounties: Record<string, SimBounty>;
  submissions: Record<string, SimSubmission>;
  agents: Record<string, SimAgent>;
  slot: number;
};

function txSig(): string {
  return createHash("sha256").update(randomBytes(32)).digest("hex");
}

function hexHash(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export class SimLedger {
  state: SimState;

  constructor(state?: SimState) {
    this.state =
      state ??
      ({
        programId: "SimScoutMarket11111111111111111111111111111",
        mint: "SimTestUsdc111111111111111111111111111111",
        authority: "SimVerifier111111111111111111111111111111",
        settleGraceSecs: 600,
        bountyCounter: 0,
        balances: {},
        bounties: {},
        submissions: {},
        agents: {},
        slot: 1,
      } satisfies SimState);
  }

  static load(file: string): SimLedger {
    if (!existsSync(file)) return new SimLedger();
    return new SimLedger(JSON.parse(readFileSync(file, "utf8")));
  }

  save(file: string): void {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(this.state, null, 2));
  }

  fund(pubkey: string, amount: number): void {
    this.state.balances[pubkey] = (this.state.balances[pubkey] ?? 0) + amount;
  }

  balance(pubkey: string): number {
    return this.state.balances[pubkey] ?? 0;
  }

  initialize(authority: string, settleGraceSecs: number): string {
    this.state.authority = authority;
    this.state.settleGraceSecs = settleGraceSecs;
    return txSig();
  }

  postBounty(args: {
    poster: string;
    specHash: string;
    k: number;
    reward: number;
    closesAt: number;
    now?: number;
  }): { txSig: string; bounty: SimBounty } {
    const now = args.now ?? Math.floor(Date.now() / 1000);
    if (args.k < 1 || args.k > 10) throw new Error("InvalidParams");
    if (args.reward <= 0 || args.reward > 1_000_000_000) throw new Error("RewardTooLarge");
    if (args.closesAt < now + 2 || args.closesAt > now + 7 * 86400) {
      throw new Error("InvalidParams");
    }
    if (this.balance(args.poster) < args.reward) throw new Error("InsufficientFunds");
    this.state.balances[args.poster]! -= args.reward;
    this.state.bountyCounter += 1;
    const id = this.state.bountyCounter;
    const vault = `vault-${id}`;
    this.state.balances[vault] = args.reward;
    const bounty: SimBounty = {
      id,
      poster: args.poster,
      vault,
      reward: args.reward,
      specHash: args.specHash,
      k: args.k,
      closesAt: args.closesAt,
      status: 0,
      winner: null,
      payout: 0,
      snapshotHash: null,
      resultHash: null,
      submissions: 0,
      createdAt: now,
      settledAt: null,
    };
    this.state.bounties[String(id)] = bounty;
    this.state.slot += 1;
    return { txSig: txSig(), bounty };
  }

  submit(args: {
    bountyId: number;
    agent: string;
    answerHash: string;
    now?: number;
  }): { txSig: string; submission: SimSubmission } {
    const now = args.now ?? Math.floor(Date.now() / 1000);
    const b = this.state.bounties[String(args.bountyId)];
    if (!b) throw new Error("BountyMissing");
    if (b.status !== 0) throw new Error("AlreadySettled");
    if (now >= b.closesAt) throw new Error("Closed");
    if (b.submissions >= 32) throw new Error("TooManySubmissions");
    const key = `${args.bountyId}:${args.agent}`;
    if (this.state.submissions[key]) throw new Error("AlreadySubmitted");
    this.state.slot += 1;
    const submission: SimSubmission = {
      bountyId: args.bountyId,
      agent: args.agent,
      answerHash: args.answerHash,
      submittedAt: now,
      slot: this.state.slot,
      txSig: txSig(),
    };
    this.state.submissions[key] = submission;
    b.submissions += 1;
    const agent = (this.state.agents[args.agent] ??= {
      agent: args.agent,
      submissions: 0,
      wins: 0,
      totalWon: 0,
    });
    agent.submissions += 1;
    return { txSig: submission.txSig, submission };
  }

  settle(args: {
    bountyId: number;
    authority: string;
    payoutBps: number;
    snapshotHash: string;
    resultHash: string;
    winner?: string | null;
    now?: number;
  }): { txSig: string; bounty: SimBounty } {
    const now = args.now ?? Math.floor(Date.now() / 1000);
    if (args.authority !== this.state.authority) throw new Error("NotAuthority");
    const b = this.state.bounties[String(args.bountyId)];
    if (!b) throw new Error("BountyMissing");
    if (b.status !== 0) throw new Error("AlreadySettled");
    if (now < b.closesAt) throw new Error("NotClosedYet");
    if (args.payoutBps < 0 || args.payoutBps > 10_000) throw new Error("InvalidParams");

    const payout = Math.floor((b.reward * args.payoutBps) / 10_000);
    const vaultBal = this.state.balances[b.vault] ?? 0;
    if (vaultBal < b.reward) throw new Error("VaultUnderfunded");

    if (args.payoutBps > 0) {
      if (!args.winner) throw new Error("NoWinnerAccount");
      const sub = this.state.submissions[`${args.bountyId}:${args.winner}`];
      if (!sub) throw new Error("NoWinnerAccount");
      this.state.balances[args.winner] = (this.state.balances[args.winner] ?? 0) + payout;
      const agent = (this.state.agents[args.winner] ??= {
        agent: args.winner,
        submissions: 0,
        wins: 0,
        totalWon: 0,
      });
      agent.wins += 1;
      agent.totalWon += payout;
      b.winner = args.winner;
    } else {
      b.winner = null;
    }
    const remainder = b.reward - payout;
    this.state.balances[b.poster] = (this.state.balances[b.poster] ?? 0) + remainder;
    this.state.balances[b.vault] = 0;
    b.payout = payout;
    b.snapshotHash = args.snapshotHash;
    b.resultHash = args.resultHash;
    b.status = args.payoutBps === 0 ? 2 : 1;
    b.settledAt = now;
    this.state.slot += 1;
    return { txSig: txSig(), bounty: b };
  }

  cancel(args: { bountyId: number; poster: string }): string {
    const b = this.state.bounties[String(args.bountyId)];
    if (!b) throw new Error("BountyMissing");
    if (b.poster !== args.poster) throw new Error("NotAuthority");
    if (b.status !== 0) throw new Error("AlreadySettled");
    if (b.submissions > 0) throw new Error("HasSubmissions");
    this.state.balances[b.poster] = (this.state.balances[b.poster] ?? 0) + b.reward;
    this.state.balances[b.vault] = 0;
    b.status = 3;
    return txSig();
  }

  reclaim(args: { bountyId: number; poster: string; now?: number }): string {
    const now = args.now ?? Math.floor(Date.now() / 1000);
    const b = this.state.bounties[String(args.bountyId)];
    if (!b) throw new Error("BountyMissing");
    if (b.poster !== args.poster) throw new Error("NotAuthority");
    if (b.status !== 0) throw new Error("AlreadySettled");
    if (now < b.closesAt + this.state.settleGraceSecs) throw new Error("GraceNotElapsed");
    this.state.balances[b.poster] = (this.state.balances[b.poster] ?? 0) + b.reward;
    this.state.balances[b.vault] = 0;
    b.status = 2;
    return txSig();
  }

  getBounty(id: number): SimBounty | undefined {
    return this.state.bounties[String(id)];
  }

  listSubmissions(bountyId: number): SimSubmission[] {
    return Object.values(this.state.submissions).filter((s) => s.bountyId === bountyId);
  }
}

export function fakePubkey(label: string): string {
  return hexHash(label).slice(0, 44);
}
