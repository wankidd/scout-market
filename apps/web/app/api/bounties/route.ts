import { NextResponse } from "next/server";
import { listBundles, loadBundle } from "../../../lib/bundles";

export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status");
  let items = listBundles().map((b) => ({
    id: b.id,
    title: b.title,
    winner: b.winner,
    status: b.status,
  }));
  if (status) items = items.filter((i) => i.status === status);
  return NextResponse.json({ bounties: items });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body?.specHash || !body?.spec) {
    return NextResponse.json({ error: "spec and specHash required" }, { status: 400 });
  }
  // Spec registration — hash must match onchain account (checked by worker/indexer).
  return NextResponse.json({
    ok: true,
    note: "Registered locally; chain hash match enforced on settle path",
    specHash: body.specHash,
  });
}
