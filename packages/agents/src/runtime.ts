import type { Answer, BountySpec, Candidate, Evidence } from "@scout/shared";
import type { DataClient } from "@scout/data";

export type StrategyContext = {
  spec: BountySpec;
  bountyId: number;
  agent: string;
  data: DataClient;
  maxCalls: number;
  asOf?: string;
};

export type Strategy = (ctx: StrategyContext) => Promise<{
  candidates: Candidate[];
  evidence: Evidence[];
}>;

export type ScoutDef = {
  id: string;
  name: string;
  strategyId: string;
  strategy: Strategy;
  pubkey: string;
};

export async function runScout(
  scout: ScoutDef,
  ctx: Omit<StrategyContext, "agent"> & { createdAt?: string },
): Promise<Answer> {
  const started = Date.now();
  const deadline = started + ctx.spec.windowSec * 1000;
  const result = await scout.strategy({ ...ctx, agent: scout.pubkey });
  if (Date.now() > deadline) {
    // still submit what we have
  }
  return {
    bountyId: ctx.bountyId,
    agent: scout.pubkey,
    strategy: scout.strategyId,
    candidates: result.candidates.slice(0, 20),
    evidence: result.evidence,
    createdAt: ctx.createdAt ?? new Date().toISOString(),
  };
}
