import { NextResponse } from "next/server";
import { loadBundle } from "../../../../lib/bundles";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const bundle = loadBundle(id);
  if (!bundle) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({
    id: bundle.program.bountyId,
    spec: bundle.spec,
    status: bundle.result.payoutBps > 0 ? "settled" : "refunded",
    submissions: bundle.submissions,
    result: bundle.result,
  });
}
