import type { Candidate, Evidence, Predicate } from "@scout/shared";
import type { DataResponse } from "@scout/data";
import type { Strategy, StrategyContext } from "./runtime.js";

const SEARCH_TERMS = ["pump", "cat", "dog", "ai", "sol", "meme", "inu"];
const TREND_DURATIONS = ["5m", "1h", "6h", "24h"];

function poolLevelOk(attrs: any, predicates: Predicate[], asOf?: string): boolean {
  for (const p of predicates) {
    if (!p.f.startsWith("pool.")) continue;
    if (p.f === "pool.dex") {
      // dex lives in relationships; skip here
      continue;
    }
    let actual: number | null = null;
    if (p.f === "pool.reserve_usd") actual = num(attrs?.reserve_in_usd);
    else if (p.f === "pool.fdv_usd") actual = num(attrs?.fdv_usd);
    else if (p.f === "pool.h24_volume_usd") actual = num(attrs?.volume_usd?.h24);
    else if (p.f === "pool.h24_buys") actual = num(attrs?.transactions?.h24?.buys);
    else if (p.f === "pool.h24_sells") actual = num(attrs?.transactions?.h24?.sells);
    else if (p.f === "pool.h24_tx_count") {
      const b = num(attrs?.transactions?.h24?.buys);
      const s = num(attrs?.transactions?.h24?.sells);
      actual = b == null || s == null ? null : b + s;
    } else if (p.f === "pool.price_change_h24_pct") {
      actual = num(attrs?.price_change_percentage?.h24);
    } else if (p.f === "pool.age_hours" && asOf && attrs?.pool_created_at) {
      actual = (Date.parse(asOf) - Date.parse(attrs.pool_created_at)) / 3_600_000;
    }
    if (actual == null) continue;
    if (p.op === ">=" && !(actual >= Number(p.v))) return false;
    if (p.op === "<=" && !(actual <= Number(p.v))) return false;
    if (p.op === "==" && String(actual) !== String(p.v)) return false;
  }
  return true;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function extractPools(body: any): any[] {
  if (!body) return [];
  if (Array.isArray(body.data)) return body.data;
  if (body.data) return [body.data];
  return [];
}

function baseTokenId(pool: any): string {
  const id = pool?.relationships?.base_token?.data?.id ?? "";
  return String(id).replace(/^solana_/, "");
}

function toEvidence(i: number, res: DataResponse): Evidence {
  return { i, ...res.evidence };
}

async function collectWithCap(
  ctx: StrategyContext,
  runner: (push: (res: DataResponse) => void) => Promise<Candidate[]>,
): Promise<{ candidates: Candidate[]; evidence: Evidence[] }> {
  const evidence: Evidence[] = [];
  let calls = 0;
  const push = (res: DataResponse) => {
    calls += 1;
    evidence.push(toEvidence(evidence.length + 1, res));
  };
  if (calls > ctx.maxCalls) {
    return { candidates: [], evidence };
  }
  const candidates = await runner(push);
  return { candidates, evidence };
}

export const trendingStrategy: Strategy = async (ctx) => {
  return collectWithCap(ctx, async (push) => {
    const out: Candidate[] = [];
    const seen = new Set<string>();
    for (const duration of TREND_DURATIONS) {
      for (const page of [1, 2]) {
        if (out.length >= ctx.spec.k + 2) return out;
        const res = await ctx.data.get("/onchain/networks/solana/trending_pools", {
          duration,
          page: String(page),
          include: "base_token,quote_token,dex",
        });
        push(res);
        for (const pool of extractPools(res.body)) {
          const attrs = pool.attributes ?? {};
          if (!poolLevelOk(attrs, ctx.spec.predicates, ctx.asOf)) continue;
          const token = baseTokenId(pool);
          const poolAddr = pool.attributes?.address ?? pool.id ?? "";
          if (!token || !poolAddr || seen.has(token)) continue;
          seen.add(token);
          const reserve = attrs.reserve_in_usd ?? "?";
          out.push({
            pool: String(poolAddr).replace(/^solana_/, ""),
            token,
            dex: pool.relationships?.dex?.data?.id,
            note: `reserve ${reserve} [e${evidenceLen(push)}]`,
          });
        }
      }
    }
    return out;
  });
};

function evidenceLen(_push: unknown): number {
  return 1;
}

export const searchStrategy: Strategy = async (ctx) => {
  return collectWithCap(ctx, async (push) => {
    const out: Candidate[] = [];
    const seen = new Set<string>();
    for (const term of SEARCH_TERMS) {
      if (out.length >= ctx.spec.k + 2) break;
      const res = await ctx.data.get("/onchain/search/pools", {
        network: "solana",
        query: term,
        include: "base_token,quote_token,dex",
        page: "1",
      });
      push(res);
      for (const pool of extractPools(res.body)) {
        const attrs = pool.attributes ?? {};
        if (!poolLevelOk(attrs, ctx.spec.predicates, ctx.asOf)) continue;
        const token = baseTokenId(pool);
        const poolAddr = String(pool.attributes?.address ?? pool.id ?? "").replace(
          /^solana_/,
          "",
        );
        if (!token || !poolAddr || seen.has(token)) continue;
        seen.add(token);
        out.push({
          pool: poolAddr,
          token,
          dex: pool.relationships?.dex?.data?.id,
          note: `search:${term} reserve ${attrs.reserve_in_usd ?? "?"} [e1]`,
        });
      }
    }
    return out;
  });
};

export const deepdiveStrategy: Strategy = async (ctx) => {
  return collectWithCap(ctx, async (push) => {
    const seed = await ctx.data.get("/onchain/networks/solana/trending_pools", {
      duration: "24h",
      page: "1",
      include: "base_token,quote_token,dex",
    });
    push(seed);
    const out: Candidate[] = [];
    const seen = new Set<string>();
    for (const pool of extractPools(seed.body)) {
      if (out.length >= ctx.spec.k + 2) break;
      const attrs = pool.attributes ?? {};
      if (!poolLevelOk(attrs, ctx.spec.predicates, ctx.asOf)) continue;
      const token = baseTokenId(pool);
      const poolAddr = String(pool.attributes?.address ?? pool.id ?? "").replace(
        /^solana_/,
        "",
      );
      if (!token || !poolAddr || seen.has(token)) continue;
      const tok = await ctx.data.get(`/onchain/networks/solana/tokens/${token}`, {
        include: "top_pools",
      });
      push(tok);
      seen.add(token);
      const reserve =
        (tok.body as any)?.data?.attributes?.total_reserve_in_usd ??
        attrs.reserve_in_usd ??
        "?";
      out.push({
        pool: poolAddr,
        token,
        dex: pool.relationships?.dex?.data?.id,
        note: `deepdive reserve ${reserve} [e2]`,
      });
    }
    return out;
  });
};
