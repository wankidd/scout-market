import { spawn } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

async function run(cmd: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT, stdio: "inherit", shell: true });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`)),
    );
  });
}

await run("pnpm", ["exec", "tsx", "scripts/demo.ts"]);
console.log("[replay] starting web on :3000 — open / for board / arena");
await run("pnpm", ["--filter", "@scout/web", "dev"]);
