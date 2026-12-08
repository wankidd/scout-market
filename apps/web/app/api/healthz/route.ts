import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "scout-market",
    mode: process.env.SCOUT_DATA_ROUTE ?? "cassette",
  });
}
