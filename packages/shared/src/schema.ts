import { z } from "zod";
import { FIELD_IDS, IN_ONLY_FIELDS, type FieldId } from "./fields.js";
import { findBannedTerm } from "./copy-lint.js";
import { hashCanonical } from "./canonical.js";

export const FieldIdSchema = z.enum(FIELD_IDS);

export const PredicateSchema = z
  .object({
    f: FieldIdSchema,
    op: z.enum([">=", "<=", "==", "in"]),
    v: z.union([z.number(), z.string(), z.array(z.string())]),
  })
  .superRefine((p, ctx) => {
    if (p.op === "in") {
      if (!IN_ONLY_FIELDS.has(p.f as FieldId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `"in" only allowed on pool.dex and authority fields, not ${p.f}`,
        });
      }
      if (!Array.isArray(p.v)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `"in" requires a string[] value`,
        });
      }
    } else if (Array.isArray(p.v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `array values only valid with "in"`,
      });
    }
  });

export const BountySpecSchema = z
  .object({
    v: z.literal(1),
    title: z.string().min(1).max(120),
    network: z.literal("solana"),
    k: z.number().int().min(1).max(10),
    maxFails: z.number().int().min(0).max(5),
    predicates: z.array(PredicateSchema).min(1).max(8),
    windowSec: z.number().int().min(60).max(86400),
    distinct: z.literal("token"),
  })
  .superRefine((spec, ctx) => {
    const banned = findBannedTerm(spec.title);
    if (banned) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["title"],
        message: `title contains banned term: "${banned}"`,
      });
    }
  });

export type Predicate = z.infer<typeof PredicateSchema>;
export type BountySpec = z.infer<typeof BountySpecSchema>;

export function parseBountySpec(input: unknown): BountySpec {
  return BountySpecSchema.parse(input);
}

export function specHash(spec: BountySpec): string {
  return hashCanonical(spec);
}

export const EvidenceSchema = z.object({
  i: z.number().int(),
  route: z.enum(["x402", "key", "cassette"]),
  method: z.literal("GET"),
  path: z.string(),
  query: z.record(z.string()),
  status: z.number().int(),
  bodySha256: z.string(),
  fetchedAt: z.string(),
  payment: z
    .object({
      network: z.string(),
      tx: z.string(),
      amountBase: z.string(),
      payTo: z.string(),
      payer: z.string(),
    })
    .optional(),
});

export const CandidateSchema = z.object({
  pool: z.string(),
  token: z.string(),
  dex: z.string().optional(),
  note: z.string(),
});

export const AnswerSchema = z.object({
  bountyId: z.number().int(),
  agent: z.string(),
  strategy: z.string(),
  candidates: z.array(CandidateSchema).max(20),
  evidence: z.array(EvidenceSchema),
  createdAt: z.string(),
});

export type Evidence = z.infer<typeof EvidenceSchema>;
export type Candidate = z.infer<typeof CandidateSchema>;
export type Answer = z.infer<typeof AnswerSchema>;

export function answerHash(answer: Answer): string {
  return hashCanonical(answer);
}
