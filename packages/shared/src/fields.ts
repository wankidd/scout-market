export const FIELD_IDS = [
  "pool.reserve_usd",
  "pool.fdv_usd",
  "pool.h24_volume_usd",
  "pool.h24_tx_count",
  "pool.h24_buys",
  "pool.h24_sells",
  "pool.price_change_h24_pct",
  "pool.age_hours",
  "pool.dex",
  "token.gt_score",
  "token.mint_authority",
  "token.freeze_authority",
  "token.holder_count",
  "token.top10_pct",
] as const;

export type FieldId = (typeof FIELD_IDS)[number];

export const IN_ONLY_FIELDS = new Set<FieldId>([
  "pool.dex",
  "token.mint_authority",
  "token.freeze_authority",
]);
