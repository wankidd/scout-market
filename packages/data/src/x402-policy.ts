import { PolicyViolation } from "./types.js";

export type X402Requirements = {
  scheme: string;
  network: string;
  asset: string;
  payTo: string;
  amount: string;
  extra?: Record<string, unknown>;
};

export type X402PolicyConfig = {
  network: string;
  asset: string;
  payTo: string;
  maxPerCallBase: number;
  maxSpendBase: number;
};

export class SpendBudget {
  spent = 0;
  constructor(public maxSpendBase: number) {}
  canSpend(amount: number): boolean {
    return this.spent + amount <= this.maxSpendBase;
  }
  record(amount: number): void {
    this.spent += amount;
  }
}

export function parsePaymentRequiredHeader(header: string): X402Requirements[] {
  const json = Buffer.from(header, "base64").toString("utf8");
  const parsed = JSON.parse(json);
  const accepts = parsed.accepts ?? parsed.accepted ?? parsed;
  const list = Array.isArray(accepts) ? accepts : [accepts];
  return list.map((a: any) => ({
    scheme: String(a.scheme ?? ""),
    network: String(a.network ?? ""),
    asset: String(a.asset ?? a.token ?? ""),
    payTo: String(a.payTo ?? a.pay_to ?? ""),
    amount: String(a.amount ?? a.maxAmountRequired ?? ""),
    extra: a.extra,
  }));
}

export function selectSolanaRequirement(
  reqs: X402Requirements[],
  policy: X402PolicyConfig,
  budget: SpendBudget,
): X402Requirements {
  const match = reqs.find(
    (r) =>
      r.scheme === "exact" &&
      r.network === policy.network &&
      r.asset === policy.asset &&
      r.payTo === policy.payTo,
  );
  if (!match) {
    throw new PolicyViolation("no matching Solana USDC exact requirement");
  }
  const amount = Number(match.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new PolicyViolation(`invalid amount: ${match.amount}`);
  }
  if (amount > policy.maxPerCallBase) {
    throw new PolicyViolation(
      `amount ${amount} exceeds X402_MAX_PER_CALL_BASE ${policy.maxPerCallBase}`,
    );
  }
  if (!budget.canSpend(amount)) {
    throw new PolicyViolation(
      `amount ${amount} would exceed AGENT_MAX_SPEND_BASE ${budget.maxSpendBase}`,
    );
  }
  return match;
}
