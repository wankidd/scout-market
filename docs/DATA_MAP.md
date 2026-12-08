# Data map

See PRD §8.3–8.4. Predicate fields resolve from verifier snapshot bodies:

- `pool.reserve_usd` ← `data.attributes.reserve_in_usd`
- `pool.h24_tx_count` ← buys + sells in `transactions.h24`
- `pool.age_hours` ← `(asOf - pool_created_at) / 3600`
- `token.mint_authority` / `freeze_authority` ← `'no'` when revoked
- `token.top10_pct` ← `holders.distribution_percentage.top_10`

All scout discovery calls go through `DataClient` (`key` | `x402` | `cassette`). The browser never calls CoinGecko hosts.
