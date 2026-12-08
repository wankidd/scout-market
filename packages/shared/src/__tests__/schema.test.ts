import { describe, expect, it } from "vitest";
import { parseBountySpec, specHash } from "../schema.js";
import { demoSpec } from "../presets.js";

describe("BountySpec FR-01", () => {
  it("same hash regardless of key order", () => {
    const a = demoSpec();
    const b = JSON.parse(
      JSON.stringify({
        distinct: a.distinct,
        windowSec: a.windowSec,
        predicates: a.predicates,
        maxFails: a.maxFails,
        k: a.k,
        network: a.network,
        title: a.title,
        v: a.v,
      }),
    );
    expect(specHash(parseBountySpec(a))).toBe(specHash(parseBountySpec(b)));
  });

  it("rejects unknown field id", () => {
    expect(() =>
      parseBountySpec({
        ...demoSpec(),
        predicates: [{ f: "pool.moon_score", op: ">=", v: 1 }],
      }),
    ).toThrow();
  });

  it("rejects k=0", () => {
    expect(() => parseBountySpec({ ...demoSpec(), k: 0 })).toThrow();
  });

  it("rejects promotional title", () => {
    expect(() =>
      parseBountySpec({ ...demoSpec(), title: "tokens that will pump 100x" }),
    ).toThrow(/banned/);
  });

  it("rejects in on numeric field", () => {
    expect(() =>
      parseBountySpec({
        ...demoSpec(),
        predicates: [{ f: "pool.reserve_usd", op: "in", v: ["1"] }],
      }),
    ).toThrow();
  });
});
