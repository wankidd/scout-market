import type { BountySpec, Candidate, Predicate } from "./schema.js";
import type { FieldId } from "./fields.js";

export type Cell = {
  f: FieldId;
  op: string;
  v: unknown;
  actual: unknown;
  ok: boolean | null;
  source: { endpoint: string; jsonPath: string };
};

export type Verdict = {
  candidate: Candidate;
  cells: Cell[];
  pass: boolean | null;
};

export type Snapshot = {
  asOf: string;
  pools: Record<string, unknown>;
  tokens: Record<string, unknown>;
};

type PathSource = { endpoint: string; jsonPath: string; value: unknown };

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function getAttr(body: unknown, ...path: string[]): unknown {
  let cur: any = body;
  for (const p of path) {
    if (cur == null) return null;
    cur = cur[p];
  }
  return cur ?? null;
}

function poolBody(snapshot: Snapshot, pool: string): unknown {
  return snapshot.pools[pool] ?? null;
}

function tokenBody(snapshot: Snapshot, token: string): unknown {
  return snapshot.tokens[token] ?? null;
}

function resolveField(
  f: FieldId,
  snapshot: Snapshot,
  candidate: Candidate,
): PathSource {
  const pool = poolBody(snapshot, candidate.pool);
  const token = tokenBody(snapshot, candidate.token);
  const asOfMs = Date.parse(snapshot.asOf);

  switch (f) {
    case "pool.reserve_usd":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.reserve_in_usd",
        value: num(getAttr(pool, "data", "attributes", "reserve_in_usd")),
      };
    case "pool.fdv_usd":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.fdv_usd",
        value: num(getAttr(pool, "data", "attributes", "fdv_usd")),
      };
    case "pool.h24_volume_usd":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.volume_usd.h24",
        value: num(getAttr(pool, "data", "attributes", "volume_usd", "h24")),
      };
    case "pool.h24_buys":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.transactions.h24.buys",
        value: num(getAttr(pool, "data", "attributes", "transactions", "h24", "buys")),
      };
    case "pool.h24_sells":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.transactions.h24.sells",
        value: num(getAttr(pool, "data", "attributes", "transactions", "h24", "sells")),
      };
    case "pool.h24_tx_count": {
      const buys = num(getAttr(pool, "data", "attributes", "transactions", "h24", "buys"));
      const sells = num(getAttr(pool, "data", "attributes", "transactions", "h24", "sells"));
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.transactions.h24.buys+sells",
        value: buys == null || sells == null ? null : buys + sells,
      };
    }
    case "pool.price_change_h24_pct":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.attributes.price_change_percentage.h24",
        value: num(
          getAttr(pool, "data", "attributes", "price_change_percentage", "h24"),
        ),
      };
    case "pool.age_hours": {
      const created = getAttr(pool, "data", "attributes", "pool_created_at");
      const createdMs = typeof created === "string" ? Date.parse(created) : NaN;
      return {
        endpoint: "pools/{address}",
        jsonPath: "(asOf - pool_created_at)/3600",
        value:
          Number.isFinite(createdMs) && Number.isFinite(asOfMs)
            ? (asOfMs - createdMs) / 3_600_000
            : null,
      };
    }
    case "pool.dex":
      return {
        endpoint: "pools/{address}",
        jsonPath: "data.relationships.dex.data.id",
        value: getAttr(pool, "data", "relationships", "dex", "data", "id"),
      };
    case "token.gt_score":
      return {
        endpoint: "tokens/{address}/info",
        jsonPath: "data.attributes.gt_score",
        value: num(getAttr(token, "data", "attributes", "gt_score")),
      };
    case "token.mint_authority":
      return {
        endpoint: "tokens/{address}/info",
        jsonPath: "data.attributes.mint_authority",
        value: getAttr(token, "data", "attributes", "mint_authority"),
      };
    case "token.freeze_authority":
      return {
        endpoint: "tokens/{address}/info",
        jsonPath: "data.attributes.freeze_authority",
        value: getAttr(token, "data", "attributes", "freeze_authority"),
      };
    case "token.holder_count":
      return {
        endpoint: "tokens/{address}/info",
        jsonPath: "data.attributes.holders.count",
        value: num(getAttr(token, "data", "attributes", "holders", "count")),
      };
    case "token.top10_pct":
      return {
        endpoint: "tokens/{address}/info",
        jsonPath: "data.attributes.holders.distribution_percentage.top_10",
        value: num(
          getAttr(
            token,
            "data",
            "attributes",
            "holders",
            "distribution_percentage",
            "top_10",
          ),
        ),
      };
  }
}

function compare(op: Predicate["op"], actual: unknown, expected: unknown): boolean | null {
  if (actual === null || actual === undefined) return null;
  if (op === "in") {
    if (!Array.isArray(expected)) return null;
    return expected.map(String).includes(String(actual));
  }
  if (op === "==") {
    return String(actual) === String(expected);
  }
  const a = num(actual);
  const e = num(expected);
  if (a == null || e == null) return null;
  if (op === ">=") return a >= e;
  if (op === "<=") return a <= e;
  return null;
}

export function evaluate(
  spec: BountySpec,
  snapshot: Snapshot,
  candidate: Candidate,
): Verdict {
  const cells: Cell[] = spec.predicates.map((p) => {
    const src = resolveField(p.f, snapshot, candidate);
    const ok = compare(p.op, src.value, p.v);
    return {
      f: p.f,
      op: p.op,
      v: p.v,
      actual: src.value,
      ok,
      source: { endpoint: src.endpoint, jsonPath: src.jsonPath },
    };
  });

  const hasFail = cells.some((c) => c.ok === false);
  const hasUnknown = cells.some((c) => c.ok === null);
  let pass: boolean | null;
  if (hasFail) pass = false;
  else if (hasUnknown) pass = null;
  else pass = true;

  return { candidate, cells, pass };
}
