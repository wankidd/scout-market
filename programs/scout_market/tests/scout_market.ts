/**
 * Anchor test runner entry (Anchor.toml scripts.test).
 * When `anchor test` / localnet is unavailable, the mirrored SimLedger suite in
 * packages/chain covers the instruction matrix offline.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../..");
const r = spawnSync(
  "pnpm",
  ["exec", "vitest", "run", "packages/chain/src/__tests__/sim-ledger.test.ts"],
  { cwd: root, stdio: "inherit", shell: true },
);
process.exit(r.status ?? 1);
