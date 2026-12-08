/** FR-23 banned promotional / advice terms for titles and UI prose. */
export const BANNED_TERMS = [
  "buy",
  "sell",
  "moon",
  "alpha",
  "gem",
  "100x",
  "guaranteed",
  "will rise",
  "will go",
  "will pump",
  "safe",
  "rug",
  "scam",
] as const;

const BANNED_RE = new RegExp(
  `\\b(${BANNED_TERMS.map((t) => t.replace(/\s+/g, "\\s+")).join("|")})\\b`,
  "i",
);

export function findBannedTerm(text: string): string | null {
  const m = text.match(BANNED_RE);
  return m ? m[1]! : null;
}

export function assertCleanCopy(text: string, label = "text"): void {
  const hit = findBannedTerm(text);
  if (hit) {
    throw new Error(`${label} contains banned term: "${hit}"`);
  }
}

export const FOOTER_COPY =
  "Matches criteria at a snapshot. Not financial advice. Escrow is devnet test USDC with no value.";

export const ATTRIBUTION_COPY =
  "Data provided by CoinGecko / On-chain data provided by GeckoTerminal. Verdicts are ours, not CoinGecko's.";
