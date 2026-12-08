import "dotenv/config";
import { createServer } from "node:http";
import path from "node:path";
import { existsSync } from "node:fs";
import { SimLedger } from "@scout/chain";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const PORT = Number(process.env.WORKER_PORT ?? 3001);
const ledgerPath = path.join(ROOT, "data", "ledger.json");

const clients = new Set<import("node:http").ServerResponse>();

function broadcast(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(payload);
}

const server = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        ok: true,
        ledger: existsSync(ledgerPath),
        clients: clients.size,
      }),
    );
    return;
  }
  if (req.url === "/api/stream") {
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  res.writeHead(404);
  res.end("not found");
});

server.listen(PORT, () => {
  console.log(`[worker] listening :${PORT}`);
  if (existsSync(ledgerPath)) {
    const ledger = SimLedger.load(ledgerPath);
    broadcast("ledger.loaded", { bounties: Object.keys(ledger.state.bounties).length });
  }
});

// Poll stub — settle worker watches open bounties (sim path handled by pnpm demo).
setInterval(() => {
  if (!existsSync(ledgerPath)) return;
  const ledger = SimLedger.load(ledgerPath);
  for (const b of Object.values(ledger.state.bounties)) {
    if (b.status === 0) {
      broadcast("bounty.open", { id: b.id, closesAt: b.closesAt });
    }
  }
}, 5000);
