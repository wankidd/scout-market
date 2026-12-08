import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd(), "../..");
const BUNDLE_DIR = path.join(ROOT, "data", "bundles");

export type Bundle = {
  mode?: string;
  spec: { title: string; k: number; predicates: { f: string; op: string; v: unknown }[] };
  specHash: string;
  submissions: any[];
  snapshot: any;
  snapshotHash: string;
  verdicts: any[];
  result: {
    bountyId: number;
    winner: string | null;
    payoutBps: number;
    perSubmission: any[];
  };
  resultHash: string;
  program: { id: string; bountyId: number; settleTx?: string; mode?: string };
  attribution?: string;
};

export function listBundles(): { id: number; title: string; winner: string | null; status: string }[] {
  if (!existsSync(BUNDLE_DIR)) return [];
  return readdirSync(BUNDLE_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const b = JSON.parse(readFileSync(path.join(BUNDLE_DIR, f), "utf8")) as Bundle;
      return {
        id: b.program.bountyId,
        title: b.spec.title,
        winner: b.result.winner,
        status: b.result.payoutBps > 0 ? "settled" : "refunded",
      };
    })
    .sort((a, b) => b.id - a.id);
}

export function loadBundle(id: string | number): Bundle | null {
  const p = path.join(BUNDLE_DIR, `${id}.json`);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8")) as Bundle;
}

export function loadLatestBundle(): Bundle | null {
  const list = listBundles();
  if (list.length === 0) return null;
  return loadBundle(list[0]!.id);
}
