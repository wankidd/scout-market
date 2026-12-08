import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "Answer",
    type: "object",
    required: ["bountyId", "agent", "strategy", "candidates", "evidence", "createdAt"],
    properties: {
      bountyId: { type: "integer" },
      agent: { type: "string" },
      strategy: { type: "string" },
      candidates: {
        type: "array",
        maxItems: 20,
        items: {
          type: "object",
          required: ["pool", "token", "note"],
          properties: {
            pool: { type: "string" },
            token: { type: "string" },
            dex: { type: "string" },
            note: { type: "string" },
          },
        },
      },
      evidence: { type: "array" },
      createdAt: { type: "string" },
    },
  });
}
