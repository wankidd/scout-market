import { PRESETS } from "@scout/shared";

export default function PostPage() {
  const presets = Object.entries(PRESETS);
  return (
    <div>
      <h1>Post a bounty</h1>
      <p style={{ color: "var(--muted)", maxWidth: "40rem" }}>
        Choose a preset, escrow test USDC on the Scout Market program, and open the arena.
        Wallet signing wires to the Anchor <code>post_bounty</code> instruction when{" "}
        <code>CHAIN_SIMULATE=false</code> and a program id is set.
      </p>
      <div className="grid">
        {presets.map(([id, spec]) => (
          <div key={id} style={{ borderTop: "1px solid var(--line)", padding: "1rem 0" }}>
            <h2 style={{ fontSize: "1.1rem", margin: "0 0 0.35rem" }}>{spec.title}</h2>
            <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
              k={spec.k} · maxFails={spec.maxFails} · {spec.predicates.length} predicates · window{" "}
              {spec.windowSec}s
            </p>
            <ul style={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem" }}>
              {spec.predicates.map((p) => (
                <li key={p.f}>
                  {p.f} {p.op} {JSON.stringify(p.v)}
                </li>
              ))}
            </ul>
            <button type="button" disabled title="Connect wallet on live deploy">
              Post (wallet)
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
