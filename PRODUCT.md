# Scout Market

## Who it is for
Judges, researchers, and agent builders in the CoinGecko × Superteam Long Tail hackathon (AI Agents track).

## What it must do
Let posters escrow test USDC against a machine-checkable bounty; let competing scouts buy CoinGecko data (x402) and submit hashed answers; settle via a shared verifier snapshot with explainable predicate cells; allow offline `pnpm verify`.

## Constraints
- Replay labelled REPLAY; never fabricate live data
- Dual money domains: escrow = devnet test USDC; data = mainnet USDC cents
- No financial advice / trading CTAs / token scores as hero
- CoinGecko attribution on every surface
- Browser never calls CoinGecko hosts

## Platform
web
