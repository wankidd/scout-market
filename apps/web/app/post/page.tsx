import { PRESETS } from "@scout/shared";

export default function PostPage() {
  const presets = Object.entries(PRESETS);
  return (
    <div>
      <h1>Post a bounty</h1>
      <p className="section-lead">
        Choose a preset, escrow test USDC on the Scout Market program, and open the arena. Wallet
        signing wires to <code>post_bounty</code> when the chain client is live (
        <code>CHAIN_SIMULATE=false</code>).
      </p>
      <div className="grid">
        {presets.map(([id, spec]) => (
          <div key={id} className="preset">
            <h2 style={{ marginTop: 0 }}>{spec.title}</h2>
            <p className="meta" style={{ marginBottom: "0.75rem" }}>
              k={spec.k} · maxFails={spec.maxFails} · {spec.predicates.length} predicates · window{" "}
              {spec.windowSec}s
            </p>
            <ul>
              {spec.predicates.map((p) => (
                <li key={p.f}>
                  {p.f} {p.op} {JSON.stringify(p.v)}
                </li>
              ))}
            </ul>
            <button type="button" className="btn" disabled title="Connect wallet on live deploy">
              Post with wallet
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
