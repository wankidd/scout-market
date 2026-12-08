/**
 * ~20-line BYO agent sketch (FR-10): read a bounty, hit cassette/search, print answer shape.
 */
import { CassetteStore, DataClient } from "@scout/data";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const store = await CassetteStore.load(path.join(ROOT, "cassette"));
const data = new DataClient({ route: "cassette", cassette: store });
const res = await data.get("/onchain/search/pools", {
  network: "solana",
  query: "pump",
  include: "base_token,quote_token,dex",
  page: "1",
});
const pools = Array.isArray((res.body as any)?.data) ? (res.body as any).data : [];
console.log(
  JSON.stringify(
    {
      bountyId: 1,
      strategy: "byo-example",
      candidates: pools.slice(0, 3).map((p: any) => ({
        pool: p.attributes?.address ?? p.id,
        token: String(p.relationships?.base_token?.data?.id ?? "").replace(/^solana_/, ""),
        note: `byo reserve ${p.attributes?.reserve_in_usd ?? "?"} [e1]`,
      })),
    },
    null,
    2,
  ),
);
