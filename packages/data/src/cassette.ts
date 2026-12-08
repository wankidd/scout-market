import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import path from "node:path";
import { CassetteMiss, type DataRoute, type PaymentEvidence } from "./types.js";

export type CassetteEntry = {
  key: string;
  route: DataRoute;
  recordedAt: string;
  request: { path: string; query: Record<string, string> };
  status: number;
  body: unknown;
  payment?: PaymentEvidence | null;
};

export type CassetteMeta = {
  asOf: string;
  recordedBy: string;
  routes: Record<string, DataRoute>;
};

export function cassetteKey(
  method: string,
  reqPath: string,
  query: Record<string, string>,
): string {
  const sorted = Object.keys(query)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k]!)}`)
    .join("&");
  const raw = `${method.toUpperCase()} ${reqPath}?${sorted}`;
  return createHash("sha256").update(raw).digest("hex");
}

export class CassetteStore {
  private entries = new Map<string, CassetteEntry>();
  meta: CassetteMeta;

  constructor(
    public dir: string,
    meta?: CassetteMeta,
  ) {
    this.meta = meta ?? {
      asOf: new Date().toISOString(),
      recordedBy: "scout-market",
      routes: {},
    };
  }

  static async load(dir: string): Promise<CassetteStore> {
    const store = new CassetteStore(dir);
    const metaPath = path.join(dir, "meta.json");
    if (existsSync(metaPath)) {
      store.meta = JSON.parse(readFileSync(metaPath, "utf8"));
    }
    const jsonl = path.join(dir, "responses.jsonl");
    if (!existsSync(jsonl)) return store;
    const rl = createInterface({
      input: createReadStream(jsonl, { encoding: "utf8" }),
      crlfDelay: Infinity,
    });
    for await (const line of rl) {
      if (!line.trim()) continue;
      const entry = JSON.parse(line) as CassetteEntry;
      store.entries.set(entry.key, entry);
    }
    return store;
  }

  get(key: string): CassetteEntry {
    const e = this.entries.get(key);
    if (!e) throw new CassetteMiss(key);
    return e;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  append(entry: CassetteEntry): void {
    mkdirSync(this.dir, { recursive: true });
    const jsonl = path.join(this.dir, "responses.jsonl");
    appendFileSync(jsonl, JSON.stringify(entry) + "\n", "utf8");
    this.entries.set(entry.key, entry);
    this.meta.routes[entry.key] = entry.route;
    writeFileSync(
      path.join(this.dir, "meta.json"),
      JSON.stringify(this.meta, null, 2),
      "utf8",
    );
  }

  all(): CassetteEntry[] {
    return [...this.entries.values()];
  }
}
