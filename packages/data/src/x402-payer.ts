import {
  parsePaymentRequiredHeader,
  selectSolanaRequirement,
  SpendBudget,
  type X402PolicyConfig,
} from "./x402-policy.js";
import { PolicyViolation, type PaymentEvidence } from "./types.js";

export type PayerResult = {
  paymentSignatureHeader: string;
  payment: PaymentEvidence;
};

/**
 * Live x402 payer (FR-05). Requires @x402/fetch + @x402/svm when X402_ENABLED=true
 * and wallets are funded. Until then, unit tests use createMockPayer.
 */
export function createMockPayer(args: {
  policy: X402PolicyConfig;
  budget: SpendBudget;
  payerPubkey: string;
}): (
  reqs: ReturnType<typeof parsePaymentRequiredHeader>,
) => Promise<PayerResult> {
  return async (reqs) => {
    const match = selectSolanaRequirement(reqs, args.policy, args.budget);
    return {
      paymentSignatureHeader: Buffer.from(
        JSON.stringify({
          scheme: match.scheme,
          network: match.network,
          mock: true,
        }),
      ).toString("base64"),
      payment: {
        network: match.network,
        tx: `mock-${match.amount}-${Date.now()}`,
        amountBase: match.amount,
        payTo: match.payTo,
        payer: args.payerPubkey,
      },
    };
  };
}

export async function tryCreateLivePayer(_args: {
  keypairPath: string;
  policy: X402PolicyConfig;
  budget: SpendBudget;
}): Promise<
  | ((
      reqs: ReturnType<typeof parsePaymentRequiredHeader>,
    ) => Promise<PayerResult>)
  | null
> {
  // Live wiring: dynamic-import @x402/fetch + @x402/svm ExactSvmScheme when enabled.
  // Kept optional so CI/demo never touch mainnet.
  if (process.env.X402_ENABLED !== "true") return null;
  throw new PolicyViolation(
    "X402_ENABLED=true but live payer packages not configured on this machine yet — fund wallets and install @x402/fetch@2.33.0 + @x402/svm@2.33.0",
  );
}
